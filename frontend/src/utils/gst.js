// GST calculation shared by the server and the storefront checkout.
// Identical copies: backend/src/utils/gst.js, frontend/src/utils/gst.js, admin/src/utils/gst.js. Change all together.

const STATE_ALIASES = {
  delhi: 'delhi',
  'new delhi': 'delhi',
  'nct of delhi': 'delhi',
  orissa: 'odisha',
  pondicherry: 'puducherry',
  uttaranchal: 'uttarakhand',
};

function normalizeState(value) {
  const raw = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return STATE_ALIASES[raw] || raw;
}

function clampRate(value, fallback = 0) {
  const n = Number(value);
  const rate = Number.isFinite(n) ? n : fallback;
  return Math.min(100, Math.max(0, rate));
}

const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;

function withGstDefaults(settings = {}) {
  const upto = clampRate(settings.gstRateUpto ?? 5, 5);
  const above = clampRate(settings.gstRateAbove ?? 18, 18);
  return {
    gstEnabled: settings.gstEnabled !== false,
    gstPriceMode: settings.gstPriceMode === 'inclusive' ? 'inclusive' : 'exclusive',
    gstStoreState: settings.gstStoreState || '',
    gstSlabThreshold: Math.max(0, Number(settings.gstSlabThreshold ?? 2500) || 0),
    // 'net': the slab is judged on the value per piece before coupon discount and without GST.
    // 'listed': on the listed price per piece.
    gstSlabBasis: settings.gstSlabBasis === 'listed' ? 'listed' : 'net',
    gstRateUpto: upto,
    gstRateAbove: above,
    gstCgstUpto: settings.gstCgstUpto == null ? upto / 2 : clampRate(settings.gstCgstUpto),
    gstSgstUpto: settings.gstSgstUpto == null ? upto / 2 : clampRate(settings.gstSgstUpto),
    gstIgstUpto: settings.gstIgstUpto == null ? upto : clampRate(settings.gstIgstUpto),
    gstCgstAbove: settings.gstCgstAbove == null ? above / 2 : clampRate(settings.gstCgstAbove),
    gstSgstAbove: settings.gstSgstAbove == null ? above / 2 : clampRate(settings.gstSgstAbove),
    gstIgstAbove: settings.gstIgstAbove == null ? above : clampRate(settings.gstIgstAbove),
    gstOnDelivery: settings.gstOnDelivery !== false,
    gstOnPlatformFee: settings.gstOnPlatformFee !== false,
    // In tax-inclusive mode, delivery and platform fee amounts include their GST too (default).
    gstChargesInclusive: settings.gstChargesInclusive !== false,
    // 'goods': charge GST on delivery / platform fee at the order's goods rate; 'fixed': at the rate below.
    gstDeliveryRateMode: settings.gstDeliveryRateMode === 'fixed' ? 'fixed' : 'goods',
    gstDeliveryRate: clampRate(settings.gstDeliveryRate ?? 18, 18),
    gstPlatformFeeRateMode: settings.gstPlatformFeeRateMode === 'fixed' ? 'fixed' : 'goods',
    gstPlatformFeeRate: clampRate(settings.gstPlatformFeeRate ?? 18, 18),
  };
}

function lowSlab(settings) {
  return { cgst: settings.gstCgstUpto, sgst: settings.gstSgstUpto, igst: settings.gstIgstUpto };
}

function highSlab(settings) {
  return { cgst: settings.gstCgstAbove, sgst: settings.gstSgstAbove, igst: settings.gstIgstAbove };
}

// Pick the slab for one piece. With tax-inclusive prices the GST is taken out first;
// if the piece is still above the threshold at the lower rate, the higher rate applies.
function slabParts(unitValue, settings, inclusive) {
  const unit = Math.max(0, Number(unitValue) || 0);
  if (!inclusive) {
    return unit <= settings.gstSlabThreshold ? lowSlab(settings) : highSlab(settings);
  }
  const low = lowSlab(settings);
  const lowRate = Math.max(low.igst, low.cgst + low.sgst);
  const valueAtLowRate = unit / (1 + lowRate / 100);
  return valueAtLowRate <= settings.gstSlabThreshold ? low : highSlab(settings);
}

function partsForLine(unitValue, line, settings, inclusive) {
  const empty = { cgst: 0, sgst: 0, igst: 0 };
  if (!settings.gstEnabled) return empty;
  const treatment = line?.gstTreatment || 'slab';
  if (treatment === 'exempt') return empty;
  const slab = slabParts(unitValue, settings, inclusive);
  if (treatment === 'fixed') {
    const total = clampRate(line?.gstRate);
    const intra = slab.cgst + slab.sgst;
    if (intra <= 0) return { cgst: total / 2, sgst: total / 2, igst: total };
    return {
      cgst: (total * slab.cgst) / intra,
      sgst: (total * slab.sgst) / intra,
      igst: total,
    };
  }
  return slab;
}

function taxOn(net, rate, inclusive) {
  if (rate <= 0 || net <= 0) return 0;
  return inclusive ? (net * rate) / (100 + rate) : (net * rate) / 100;
}

function calculateGst({
  lines = [],
  couponDiscount = 0,
  deliveryCharge = 0,
  platformFee = 0,
  customerState = '',
  settings = {},
} = {}) {
  const config = withGstDefaults(settings);
  const storeState = normalizeState(config.gstStoreState);
  const buyerState = normalizeState(customerState);
  const known = Boolean(storeState && buyerState);
  const supplyType = known && storeState !== buyerState ? 'inter' : 'intra';
  const inclusive = config.gstPriceMode === 'inclusive';
  const chargesInclusive = inclusive && config.gstChargesInclusive;

  const priced = lines.map((line) => {
    const quantity = Math.max(0, Number(line.quantity) || 0);
    const unit = Math.max(0, Number(line.price) || 0);
    return { line, quantity, unit, gross: unit * quantity };
  });

  const goodsGross = priced.reduce((sum, line) => sum + line.gross, 0);
  const coupon = Math.min(goodsGross, Math.max(0, Number(couponDiscount) || 0));

  let goodsTax = 0;
  let goodsCgst = 0;
  let goodsSgst = 0;
  let goodsIgst = 0;
  let taxableNet = 0;
  let weightCgst = 0;
  let weightSgst = 0;
  let weightIgst = 0;
  let rateKey = null;
  let uniform = true;

  // Calculate each line's tax on its full price, then allocate the coupon across the paid amounts.
  const breakdown = priced.map((item) => {
    const share = goodsGross > 0 ? item.gross / goodsGross : 0;
    const discountedNet = Math.max(0, item.gross - coupon * share);
    const unitValue = config.gstSlabBasis === 'listed'
      ? item.unit
      : (item.quantity > 0 ? item.gross / item.quantity : 0);
    const parts = partsForLine(unitValue, item.line, config, inclusive);
    const combined = supplyType === 'inter' ? parts.igst : parts.cgst + parts.sgst;
    const tax = taxOn(item.gross, combined, inclusive);
    return {
      gross: item.gross,
      discountedNet,
      parts,
      combined,
      tax,
      taxable: inclusive ? item.gross - tax : item.gross,
    };
  });

  breakdown.forEach((line) => {
    if (line.combined > 0 && line.gross > 0) taxableNet += line.gross;
  });

  breakdown.forEach((line) => {
    if (line.combined <= 0 || line.gross <= 0 || taxableNet <= 0) return;
    goodsTax += line.tax;
    const key = `${line.parts.cgst}|${line.parts.sgst}|${line.parts.igst}`;
    if (rateKey == null) rateKey = key;
    else if (rateKey !== key) uniform = false;
    const share = line.gross / taxableNet;
    weightCgst += share * line.parts.cgst;
    weightSgst += share * line.parts.sgst;
    weightIgst += share * line.parts.igst;
    if (supplyType === 'inter') {
      goodsIgst += line.tax;
    } else {
      const intra = line.parts.cgst + line.parts.sgst;
      goodsCgst += intra > 0 ? line.tax * (line.parts.cgst / intra) : 0;
      goodsSgst += intra > 0 ? line.tax * (line.parts.sgst / intra) : 0;
    }
  });

  // GST on delivery and the platform fee: at the goods rate or at a fixed rate, as set by the admin.
  const goodsRate = { cgst: weightCgst, sgst: weightSgst, igst: weightIgst };
  const fixedRate = (rate) => ({ cgst: rate / 2, sgst: rate / 2, igst: rate });
  const charges = [];
  if (config.gstEnabled && config.gstOnDelivery) {
    charges.push({
      amount: Math.max(0, Number(deliveryCharge) || 0),
      rate: config.gstDeliveryRateMode === 'fixed' ? fixedRate(config.gstDeliveryRate) : goodsRate,
      needsGoods: config.gstDeliveryRateMode !== 'fixed',
    });
  }
  if (config.gstEnabled && config.gstOnPlatformFee) {
    charges.push({
      amount: Math.max(0, Number(platformFee) || 0),
      rate: config.gstPlatformFeeRateMode === 'fixed' ? fixedRate(config.gstPlatformFeeRate) : goodsRate,
      needsGoods: config.gstPlatformFeeRateMode !== 'fixed',
    });
  }

  let extraTax = 0;
  let extraCgst = 0;
  let extraSgst = 0;
  let extraIgst = 0;
  charges.forEach((charge) => {
    if (charge.amount <= 0 || (charge.needsGoods && taxableNet <= 0)) return;
    const combined = supplyType === 'inter' ? charge.rate.igst : charge.rate.cgst + charge.rate.sgst;
    const amount = taxOn(charge.amount, combined, chargesInclusive);
    if (amount <= 0) return;
    extraTax += amount;
    if (supplyType === 'inter') extraIgst += amount;
    else {
      const intra = charge.rate.cgst + charge.rate.sgst;
      extraCgst += intra > 0 ? amount * (charge.rate.cgst / intra) : 0;
      extraSgst += intra > 0 ? amount * (charge.rate.sgst / intra) : 0;
    }
  });

  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  const roundedTax = Math.round(goodsTax + extraTax);
  let tax = roundedTax;
  if (known && supplyType === 'inter') {
    igst = Math.round(goodsIgst + extraIgst);
    tax = igst;
  } else if (known) {
    cgst = Math.round(goodsCgst + extraCgst);
    sgst = roundedTax - cgst;
    tax = roundedTax;
  }

  // Split the rounded total between goods and charges so the parts always add up to `tax`.
  const chargesTax = Math.min(tax, Math.round(extraTax));
  const goodsTaxRounded = tax - chargesTax;
  // What is added on top of the listed amounts: nothing for tax-inclusive amounts.
  const taxAdded = (inclusive ? 0 : goodsTaxRounded) + (chargesInclusive ? 0 : chargesTax);

  const goodsGrossTotal = breakdown.reduce((sum, line) => sum + line.gross, 0);
  const goodsValueExGst = Math.max(0, goodsGrossTotal - (inclusive ? goodsTaxRounded : 0));

  const sample = uniform && rateKey
    ? {
      cgst: Number(rateKey.split('|')[0]),
      sgst: Number(rateKey.split('|')[1]),
      igst: Number(rateKey.split('|')[2]),
    }
    : null;

  let label = 'GST';
  if (!config.gstEnabled || tax <= 0) label = 'GST not applicable';
  else if (known && supplyType === 'inter') label = 'IGST';
  else if (known) label = 'CGST + SGST';
  else if (inclusive) label = 'GST included';

  return {
    tax,
    taxAdded,
    goodsTax: goodsTaxRounded,
    chargesTax,
    chargesInclusive,
    goodsValueExGst: round2(goodsValueExGst),
    cgst,
    sgst,
    igst,
    cgstRate: sample ? sample.cgst : null,
    sgstRate: sample ? sample.sgst : null,
    igstRate: sample ? sample.igst : null,
    // Per line, in the order given: GST rate, taxable value and tax (for invoices and refunds).
    lines: breakdown.map((line) => ({
      rate: round2(line.combined),
      taxableValue: round2(line.taxable),
      taxAmount: round2(line.combined > 0 ? line.tax : 0),
      netPaid: round2(inclusive
        ? line.discountedNet
        : line.discountedNet + (line.combined > 0 ? line.tax : 0)),
    })),
    label,
    inclusive,
    supplyType: known ? supplyType : 'unsplit',
    enabled: config.gstEnabled,
  };
}

// Goods price including GST, before the coupon (the "Selling Price" line at checkout).
// GST on delivery and the platform fee is shown on its own line (chargesTaxAdded).
function sellingPriceInclTax(summary = {}) {
  const subtotal = Math.max(0, Number(summary.subtotal) || 0);
  const inclusive = summary.gstInclusive === true || summary.inclusive === true;
  if (inclusive) return Math.round(subtotal);
  const goodsTax = summary.goodsTax ?? summary.taxAdded ?? summary.tax;
  return Math.round(subtotal + Math.max(0, Number(goodsTax) || 0));
}

// GST on delivery and platform fee that is added on top (0 when those amounts include GST).
function chargesTaxAdded(summary = {}) {
  if (summary.chargesInclusive) return 0;
  return Math.max(0, Number(summary.chargesTax) || 0);
}

// For a placed order: how much GST was added on top of the listed amounts and how much was
// already inside them (tax-inclusive prices). Works for older orders too, from the stored totals.
function orderTaxSplit(order = {}) {
  const tax = Math.max(0, Number(order.tax) || 0);
  const base = (Number(order.subtotal) || 0) - (Number(order.couponDiscount) || 0)
    + (Number(order.deliveryCharge) || 0) + (Number(order.platformFee) || 0);
  const added = Math.min(tax, Math.max(0, Math.round((Number(order.total) || 0) - base)));
  return { tax, added, included: Math.max(0, tax - added) };
}

export { calculateGst, sellingPriceInclTax, chargesTaxAdded, orderTaxSplit };
