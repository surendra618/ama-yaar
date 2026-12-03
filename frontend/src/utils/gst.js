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

function withGstDefaults(settings = {}) {
  const upto = clampRate(settings.gstRateUpto ?? 5, 5);
  const above = clampRate(settings.gstRateAbove ?? 18, 18);
  return {
    gstEnabled: settings.gstEnabled !== false,
    gstPriceMode: settings.gstPriceMode === 'inclusive' ? 'inclusive' : 'exclusive',
    gstStoreState: settings.gstStoreState || '',
    gstSlabThreshold: Math.max(0, Number(settings.gstSlabThreshold ?? 2500) || 0),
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
  };
}

function slabParts(unitPrice, settings) {
  const unit = Math.max(0, Number(unitPrice) || 0);
  if (unit <= settings.gstSlabThreshold) {
    return { cgst: settings.gstCgstUpto, sgst: settings.gstSgstUpto, igst: settings.gstIgstUpto };
  }
  return { cgst: settings.gstCgstAbove, sgst: settings.gstSgstAbove, igst: settings.gstIgstAbove };
}

function partsForLine(unitPrice, line, settings) {
  const empty = { cgst: 0, sgst: 0, igst: 0 };
  if (!settings.gstEnabled) return empty;
  const treatment = line?.gstTreatment || 'slab';
  if (treatment === 'exempt') return empty;
  const slab = slabParts(unitPrice, settings);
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

  const priced = lines.map((line) => {
    const quantity = Math.max(0, Number(line.quantity) || 0);
    const unit = Math.max(0, Number(line.price) || 0);
    const parts = partsForLine(unit, line, config);
    return { gross: unit * quantity, parts };
  });

  const goodsGross = priced.reduce((sum, line) => sum + line.gross, 0);
  const coupon = Math.min(goodsGross, Math.max(0, Number(couponDiscount) || 0));

  let taxableNet = 0;
  let goodsTax = 0;
  let goodsCgst = 0;
  let goodsSgst = 0;
  let goodsIgst = 0;
  let weightCgst = 0;
  let weightSgst = 0;
  let weightIgst = 0;
  let rateKey = null;
  let uniform = true;

  const nets = priced.map((line) => {
    const share = goodsGross > 0 ? line.gross / goodsGross : 0;
    return { ...line, net: Math.max(0, line.gross - coupon * share) };
  });

  nets.forEach((line) => {
    const combined = supplyType === 'inter' ? line.parts.igst : line.parts.cgst + line.parts.sgst;
    if (combined <= 0 || line.net <= 0) return;
    taxableNet += line.net;
  });

  nets.forEach((line) => {
    const combined = supplyType === 'inter' ? line.parts.igst : line.parts.cgst + line.parts.sgst;
    if (combined <= 0 || line.net <= 0 || taxableNet <= 0) return;
    const amount = taxOn(line.net, combined, inclusive);
    goodsTax += amount;
    const key = `${line.parts.cgst}|${line.parts.sgst}|${line.parts.igst}`;
    if (rateKey == null) rateKey = key;
    else if (rateKey !== key) uniform = false;
    const share = line.net / taxableNet;
    weightCgst += share * line.parts.cgst;
    weightSgst += share * line.parts.sgst;
    weightIgst += share * line.parts.igst;
    if (supplyType === 'inter') {
      goodsIgst += amount;
    } else {
      const intra = line.parts.cgst + line.parts.sgst;
      goodsCgst += intra > 0 ? amount * (line.parts.cgst / intra) : 0;
      goodsSgst += intra > 0 ? amount * (line.parts.sgst / intra) : 0;
    }
  });

  let extraBase = 0;
  if (config.gstOnDelivery) extraBase += Math.max(0, Number(deliveryCharge) || 0);
  if (config.gstOnPlatformFee) extraBase += Math.max(0, Number(platformFee) || 0);
  const extraRate = supplyType === 'inter' ? weightIgst : weightCgst + weightSgst;
  const extraTax = taxableNet > 0 && extraRate > 0 ? (extraBase * extraRate) / 100 : 0;
  let extraCgst = 0;
  let extraSgst = 0;
  let extraIgst = 0;
  if (extraTax > 0) {
    if (supplyType === 'inter') extraIgst = extraTax;
    else {
      const intra = weightCgst + weightSgst;
      extraCgst = intra > 0 ? extraTax * (weightCgst / intra) : 0;
      extraSgst = intra > 0 ? extraTax * (weightSgst / intra) : 0;
    }
  }

  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  let tax = Math.round(goodsTax + extraTax);
  if (known && supplyType === 'inter') {
    igst = Math.round(goodsIgst + extraIgst);
    tax = igst;
  } else if (known) {
    cgst = Math.round(goodsCgst + extraCgst);
    sgst = Math.round(goodsSgst + extraSgst);
    tax = cgst + sgst;
  }
  const taxAdded = inclusive ? Math.round(extraTax) : tax;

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
    cgst,
    sgst,
    igst,
    cgstRate: sample ? sample.cgst : null,
    sgstRate: sample ? sample.sgst : null,
    igstRate: sample ? sample.igst : null,
    label,
    inclusive,
    supplyType: known ? supplyType : 'unsplit',
    enabled: config.gstEnabled,
  };
}

function sellingPriceInclTax(summary = {}) {
  const subtotal = Math.max(0, Number(summary.subtotal) || 0);
  const inclusive = summary.gstInclusive === true || summary.inclusive === true;
  const included = inclusive
    ? Math.max(0, Number(summary.taxAdded) || 0)
    : Math.max(0, Number(summary.taxAdded ?? summary.tax) || 0);
  return Math.round(subtotal + included);
}

export { calculateGst, sellingPriceInclTax };
