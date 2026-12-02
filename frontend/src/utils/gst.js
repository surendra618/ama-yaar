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

function withGstDefaults(settings = {}) {
  return {
    gstEnabled: settings.gstEnabled !== false,
    gstPriceMode: settings.gstPriceMode === 'inclusive' ? 'inclusive' : 'exclusive',
    gstStoreState: settings.gstStoreState || '',
    gstSlabThreshold: Number(settings.gstSlabThreshold ?? 2500) || 0,
    gstRateUpto: Number(settings.gstRateUpto ?? 5) || 0,
    gstRateAbove: Number(settings.gstRateAbove ?? 18) || 0,
    gstOnDelivery: settings.gstOnDelivery !== false,
    gstOnPlatformFee: settings.gstOnPlatformFee !== false,
  };
}

function rateForLine(unitPrice, line, settings) {
  if (!settings.gstEnabled) return 0;
  const treatment = line?.gstTreatment || 'slab';
  if (treatment === 'exempt') return 0;
  if (treatment === 'fixed') return Math.max(0, Number(line.gstRate) || 0);
  const unit = Math.max(0, Number(unitPrice) || 0);
  return unit <= settings.gstSlabThreshold ? settings.gstRateUpto : settings.gstRateAbove;
}

export function calculateGst({
  lines = [],
  couponDiscount = 0,
  deliveryCharge = 0,
  platformFee = 0,
  customerState = '',
  settings = {},
} = {}) {
  const config = withGstDefaults(settings);
  const priced = lines.map((line) => {
    const quantity = Math.max(0, Number(line.quantity) || 0);
    const unit = Math.max(0, Number(line.price) || 0);
    return {
      gross: unit * quantity,
      rate: rateForLine(unit, line, config),
    };
  });

  const goodsGross = priced.reduce((sum, line) => sum + line.gross, 0);
  const coupon = Math.min(goodsGross, Math.max(0, Number(couponDiscount) || 0));
  let goodsTax = 0;
  let taxableNet = 0;

  priced.forEach((line) => {
    const share = goodsGross > 0 ? line.gross / goodsGross : 0;
    const net = Math.max(0, line.gross - coupon * share);
    if (line.rate <= 0 || net <= 0) return;
    taxableNet += net;
    goodsTax += config.gstPriceMode === 'inclusive'
      ? (net * line.rate) / (100 + line.rate)
      : (net * line.rate) / 100;
  });

  const weightedRate = taxableNet > 0
    ? priced.reduce((sum, line) => {
      const share = goodsGross > 0 ? line.gross / goodsGross : 0;
      const net = Math.max(0, line.gross - coupon * share);
      if (line.rate <= 0 || net <= 0) return sum;
      return sum + (net / taxableNet) * line.rate;
    }, 0)
    : 0;

  let extraBase = 0;
  if (config.gstOnDelivery) extraBase += Math.max(0, Number(deliveryCharge) || 0);
  if (config.gstOnPlatformFee) extraBase += Math.max(0, Number(platformFee) || 0);
  const extraTax = taxableNet > 0 && weightedRate > 0 ? (extraBase * weightedRate) / 100 : 0;
  const tax = Math.round(goodsTax + extraTax);
  const taxAdded = config.gstPriceMode === 'inclusive' ? Math.round(extraTax) : tax;

  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  let supplyType = 'unsplit';
  const storeState = normalizeState(config.gstStoreState);
  const buyerState = normalizeState(customerState);
  if (tax > 0 && storeState && buyerState) {
    if (storeState === buyerState) {
      cgst = Math.floor(tax / 2);
      sgst = tax - cgst;
      supplyType = 'intra';
    } else {
      igst = tax;
      supplyType = 'inter';
    }
  }

  let label = 'GST';
  if (!config.gstEnabled || tax <= 0) label = 'GST not applicable';
  else if (supplyType === 'intra') label = 'CGST + SGST';
  else if (supplyType === 'inter') label = 'IGST';
  else if (config.gstPriceMode === 'inclusive') label = 'GST included';

  return { tax, taxAdded, cgst, sgst, igst, label, inclusive: config.gstPriceMode === 'inclusive', supplyType };
}

function describeGstSupply(tax, storeState, customerState) {
  const amount = Math.max(0, Math.round(Number(tax) || 0));
  const store = normalizeState(storeState);
  const buyer = normalizeState(customerState);
  if (amount <= 0 || !store || !buyer) return null;
  if (store === buyer) {
    const cgst = Math.floor(amount / 2);
    return { label: 'CGST + SGST', cgst, sgst: amount - cgst, igst: 0 };
  }
  return { label: 'IGST', cgst: 0, sgst: 0, igst: amount };
}

export { calculateGst, describeGstSupply };
