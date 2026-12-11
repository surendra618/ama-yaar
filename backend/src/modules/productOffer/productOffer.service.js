const ProductOffer = require('./productOffer.model');
const Setting = require('../setting/setting.model');
const ApiError = require('../../utils/ApiError');

const DEFAULT_OFFERS = [
  {
    title: '₹150 OFF',
    subtitle: 'Prepaid above ₹1849',
    code: 'LEVEL1FLEX',
    badgeText: 'Auto Applied',
    showBadge: true,
    sortOrder: 1,
    isActive: true,
    discountType: 'fixed',
    discountValue: 150,
    minOrderValue: 1849,
    paymentMode: 'prepaid',
    autoApply: true,
  },
  {
    title: '₹300 OFF',
    subtitle: 'Prepaid above ₹2699',
    code: 'LEVEL2FLEX',
    badgeText: 'Auto Applied',
    showBadge: true,
    sortOrder: 2,
    isActive: true,
    discountType: 'fixed',
    discountValue: 300,
    minOrderValue: 2699,
    paymentMode: 'prepaid',
    autoApply: true,
  },
  {
    title: '₹550 OFF',
    subtitle: 'Prepaid above ₹3599',
    code: 'LEVEL3FLEX',
    badgeText: 'Auto Applied',
    showBadge: true,
    sortOrder: 3,
    isActive: true,
    discountType: 'fixed',
    discountValue: 550,
    minOrderValue: 3599,
    paymentMode: 'prepaid',
    autoApply: true,
  },
  {
    title: '₹850 OFF',
    subtitle: 'Prepaid above ₹4999',
    code: 'LEVEL4FLEX',
    badgeText: 'Auto Applied',
    showBadge: true,
    sortOrder: 4,
    isActive: true,
    discountType: 'fixed',
    discountValue: 850,
    minOrderValue: 4999,
    paymentMode: 'prepaid',
    autoApply: true,
  },
];

function parseTitleDiscount(title) {
  const text = String(title || '').trim();
  const pctMatch = text.match(/(\d+(?:\.\d+)?)\s*%/);
  if (pctMatch) {
    return {
      discountType: 'percentage',
      discountValue: Math.min(100, Math.max(0, Number(pctMatch[1]) || 0)),
    };
  }
  const flatMatch = text.match(/(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?)/i);
  if (flatMatch) {
    return {
      discountType: 'fixed',
      discountValue: Math.max(0, Number(flatMatch[1].replace(/,/g, '')) || 0),
    };
  }
  return { discountType: 'fixed', discountValue: 0 };
}

function parseSubtitleCondition(subtitle) {
  const text = String(subtitle || '').trim();
  const hasCod = /\b(cod|cash\s+on\s+delivery)\b/i.test(text);
  const hasPrepaid = /\b(prepaid|online|upi|card|netbanking)\b/i.test(text);

  let paymentMode = 'all';
  if (hasCod && !hasPrepaid) paymentMode = 'cod';
  else if (hasPrepaid && !hasCod) paymentMode = 'prepaid';

  const minMatch = text.match(/(?:above|over|min(?:imum)?|>=?)\s*(?:₹|rs\.?|inr)?\s*(\d[\d,]*)/i)
    || text.match(/₹\s*(\d[\d,]*)/);
  const minOrderValue = minMatch ? Math.max(0, Number(minMatch[1].replace(/,/g, '')) || 0) : 0;

  return { paymentMode, minOrderValue };
}

function resolveOfferRule(offer) {
  const parsedTitle = parseTitleDiscount(offer?.title);
  const parsedSub = parseSubtitleCondition(offer?.subtitle);

  const hasExplicitValue = offer?.discountValue !== undefined && offer?.discountValue !== null;
  const discountType = hasExplicitValue && offer?.discountType
    ? (offer.discountType === 'percentage' ? 'percentage' : 'fixed')
    : parsedTitle.discountType;
  const rawValue = hasExplicitValue ? Number(offer.discountValue) || 0 : parsedTitle.discountValue;
  const discountValue = discountType === 'percentage'
    ? Math.min(100, Math.max(0, rawValue))
    : Math.max(0, rawValue);

  const hasExplicitMin = offer?.minOrderValue !== undefined && offer?.minOrderValue !== null;
  const minOrderValue = hasExplicitMin
    ? Math.max(0, Number(offer.minOrderValue) || 0)
    : parsedSub.minOrderValue;

  const hasExplicitPayment = ['all', 'prepaid', 'cod'].includes(offer?.paymentMode) && (
    hasExplicitValue || hasExplicitMin || offer?.paymentMode !== 'all'
  );
  const paymentMode = hasExplicitPayment ? offer.paymentMode : parsedSub.paymentMode;

  const maxDiscount = offer?.maxDiscount !== undefined && offer?.maxDiscount !== null && offer?.maxDiscount !== ''
    ? Math.max(0, Number(offer.maxDiscount) || 0)
    : undefined;

  return {
    discountType,
    discountValue,
    maxDiscount,
    minOrderValue,
    paymentMode,
    autoApply: offer?.autoApply !== false,
  };
}

function serializeOffer(offer) {
  if (!offer) return offer;
  const plain = typeof offer.toObject === 'function' ? offer.toObject() : { ...offer };
  return {
    ...plain,
    ...resolveOfferRule(plain),
  };
}

function computeOfferDiscount(rule, subtotal) {
  const cleanSubtotal = Math.max(0, Number(subtotal) || 0);
  if (cleanSubtotal <= 0 || !(rule.discountValue > 0)) return 0;
  let discount = 0;
  if (rule.discountType === 'percentage') {
    discount = (cleanSubtotal * rule.discountValue) / 100;
    if (rule.maxDiscount > 0) discount = Math.min(discount, rule.maxDiscount);
  } else {
    discount = Math.min(cleanSubtotal, rule.discountValue);
  }
  return Math.max(0, Math.round(discount));
}

function paymentModeMatches(offerMode, targetMode) {
  if (!targetMode || targetMode === 'any') return offerMode === 'all';
  if (offerMode === 'all') return true;
  return offerMode === targetMode;
}

/**
 * Evaluate active ProductOffer rules against cart subtotal and payment mode.
 * Returns the highest matching auto-offer plus checkout-unlockable offers and threshold nudges.
 */
async function evaluateAutoOffers({ subtotal = 0, paymentMode = 'any' } = {}) {
  await ensureSeededOnce();
  const offers = await ProductOffer.find({ isActive: true }).sort({ sortOrder: 1, createdAt: 1 }).lean();
  const cleanSubtotal = Math.max(0, Number(subtotal) || 0);
  const normalizedMode = ['cod', 'prepaid'].includes(paymentMode) ? paymentMode : 'any';

  let appliedOffer = null;
  const paymentSpecificOffers = [];
  let nextOfferNudge = null;

  for (const raw of offers) {
    const rule = resolveOfferRule(raw);
    if (!rule.autoApply || !(rule.discountValue > 0)) continue;

    const qualifiesSubtotal = cleanSubtotal >= rule.minOrderValue;
    const matchesMode = paymentModeMatches(rule.paymentMode, normalizedMode);

    if (qualifiesSubtotal && matchesMode) {
      const discountAmount = computeOfferDiscount(rule, cleanSubtotal);
      if (discountAmount > 0 && (!appliedOffer || discountAmount > appliedOffer.discountAmount)) {
        appliedOffer = {
          _id: raw._id,
          code: raw.code,
          title: raw.title,
          subtitle: raw.subtitle,
          badgeText: raw.badgeText || 'Auto Applied',
          ...rule,
          discountAmount,
        };
      }
    } else if (qualifiesSubtotal && normalizedMode === 'any' && rule.paymentMode !== 'all') {
      const potentialDiscount = computeOfferDiscount(rule, cleanSubtotal);
      if (potentialDiscount > 0) {
        paymentSpecificOffers.push({
          _id: raw._id,
          code: raw.code,
          title: raw.title,
          subtitle: raw.subtitle,
          paymentMode: rule.paymentMode,
          discountAmount: potentialDiscount,
        });
      }
    } else if (!qualifiesSubtotal && cleanSubtotal > 0) {
      const modeRelevant = normalizedMode === 'any' || rule.paymentMode === 'all' || rule.paymentMode === normalizedMode;
      if (modeRelevant) {
        const amountNeeded = Math.max(0, Math.round(rule.minOrderValue - cleanSubtotal));
        if (amountNeeded > 0 && (!nextOfferNudge || amountNeeded < nextOfferNudge.amountNeeded)) {
          nextOfferNudge = {
            _id: raw._id,
            code: raw.code,
            title: raw.title,
            subtitle: raw.subtitle,
            paymentMode: rule.paymentMode,
            minOrderValue: rule.minOrderValue,
            amountNeeded,
          };
        }
      }
    }
  }

  return {
    appliedOffer,
    paymentSpecificOffers,
    nextOfferNudge,
  };
}

async function ensureSeededOnce() {
  const settings = await Setting.findOne({ key: 'delivery' }).select('productOffersSeeded').lean();
  if (settings?.productOffersSeeded) return;

  const count = await ProductOffer.countDocuments();
  if (count === 0) {
    await ProductOffer.insertMany(DEFAULT_OFFERS);
  }
  await Setting.updateOne({ key: 'delivery' }, { $set: { productOffersSeeded: true } }, { upsert: true });
}

async function markSeeded() {
  await Setting.updateOne({ key: 'delivery' }, { $set: { productOffersSeeded: true } }, { upsert: true });
}

function sanitizePayload(payload = {}, { partial = false } = {}) {
  const out = {};
  if (!partial || payload.title !== undefined) {
    const title = String(payload.title || '').trim();
    if (!title) throw new ApiError(400, 'Offer title is required (e.g. ₹150 OFF)');
    out.title = title.slice(0, 80);
  }
  if (!partial || payload.subtitle !== undefined) {
    const subtitle = String(payload.subtitle || '').trim();
    if (!subtitle) throw new ApiError(400, 'Offer condition/subtitle is required (e.g. Prepaid above ₹1849)');
    out.subtitle = subtitle.slice(0, 140);
  }
  if (!partial || payload.code !== undefined) {
    const code = String(payload.code || '').trim().toUpperCase();
    if (!code) throw new ApiError(400, 'Offer code is required (e.g. LEVEL1FLEX)');
    out.code = code.slice(0, 40);
  }
  if (payload.badgeText !== undefined) {
    out.badgeText = String(payload.badgeText || '').trim().slice(0, 40) || 'Auto Applied';
  }
  if (payload.showBadge !== undefined) {
    out.showBadge = Boolean(payload.showBadge);
  }
  if (payload.sortOrder !== undefined) {
    const num = Number(payload.sortOrder);
    out.sortOrder = Number.isFinite(num) ? Math.round(num) : 0;
  }
  if (payload.isActive !== undefined) {
    out.isActive = Boolean(payload.isActive);
  }
  if (payload.discountType !== undefined) {
    out.discountType = payload.discountType === 'percentage' ? 'percentage' : 'fixed';
  }
  if (payload.discountValue !== undefined && payload.discountValue !== '') {
    const val = Number(payload.discountValue);
    if (!Number.isFinite(val) || val < 0) throw new ApiError(400, 'Discount value cannot be negative');
    const type = out.discountType || payload.discountType || 'fixed';
    if (type === 'percentage' && val > 100) {
      throw new ApiError(400, 'Percentage discount must be between 0 and 100');
    }
    out.discountValue = val;
  }
  if (payload.maxDiscount !== undefined) {
    if (payload.maxDiscount === '' || payload.maxDiscount === null) {
      out.maxDiscount = null;
    } else {
      const maxVal = Number(payload.maxDiscount);
      if (!Number.isFinite(maxVal) || maxVal < 0) throw new ApiError(400, 'Max discount cannot be negative');
      out.maxDiscount = maxVal;
    }
  }
  if (payload.minOrderValue !== undefined && payload.minOrderValue !== '') {
    const minVal = Number(payload.minOrderValue);
    if (!Number.isFinite(minVal) || minVal < 0) throw new ApiError(400, 'Minimum order value cannot be negative');
    out.minOrderValue = minVal;
  }
  if (payload.paymentMode !== undefined) {
    if (!['all', 'prepaid', 'cod'].includes(payload.paymentMode)) {
      throw new ApiError(400, 'Payment mode must be all, prepaid, or cod');
    }
    out.paymentMode = payload.paymentMode;
  }
  if (payload.autoApply !== undefined) {
    out.autoApply = Boolean(payload.autoApply);
  }

  // Fill structured rules from title/subtitle when creating without explicit numeric rule fields
  if (!partial) {
    const inferred = resolveOfferRule({ ...out });
    if (out.discountType === undefined) out.discountType = inferred.discountType;
    if (out.discountValue === undefined) out.discountValue = inferred.discountValue;
    if (out.minOrderValue === undefined) out.minOrderValue = inferred.minOrderValue;
    if (out.paymentMode === undefined) out.paymentMode = inferred.paymentMode;
    if (out.autoApply === undefined) out.autoApply = true;
  }

  return out;
}

/**
 * Resolve final discount between an optional manual coupon and automatic ProductOffers (no stacking).
 * Keeps whichever gives the customer the greater discount (or coupon on ties / freeDelivery).
 */
async function resolveDiscountSelection({
  subtotal = 0,
  manualCouponDiscount = 0,
  manualCoupon = null,
  paymentMode = 'any',
} = {}) {
  const autoEval = await evaluateAutoOffers({ subtotal, paymentMode });
  const roundedManual = Math.max(0, Math.round(Number(manualCouponDiscount) || 0));
  const autoDiscount = Math.max(0, Math.round(Number(autoEval.appliedOffer?.discountAmount) || 0));
  const isFreeDeliveryCoupon = manualCoupon?.discountType === 'freeDelivery';

  if (manualCoupon && (roundedManual >= autoDiscount || (isFreeDeliveryCoupon && autoDiscount === 0))) {
    return {
      effectiveDiscount: roundedManual,
      useManualCoupon: true,
      appliedAutoOffer: null,
      replacedCouponCode: null,
      paymentSpecificOffers: autoEval.paymentSpecificOffers,
      nextOfferNudge: autoEval.nextOfferNudge,
    };
  }

  if (autoDiscount > 0 && autoEval.appliedOffer) {
    return {
      effectiveDiscount: autoDiscount,
      useManualCoupon: false,
      appliedAutoOffer: autoEval.appliedOffer,
      replacedCouponCode: manualCoupon ? manualCoupon.code : null,
      paymentSpecificOffers: autoEval.paymentSpecificOffers,
      nextOfferNudge: autoEval.nextOfferNudge,
    };
  }

  return {
    effectiveDiscount: 0,
    useManualCoupon: Boolean(manualCoupon),
    appliedAutoOffer: null,
    replacedCouponCode: null,
    paymentSpecificOffers: autoEval.paymentSpecificOffers,
    nextOfferNudge: autoEval.nextOfferNudge,
  };
}

async function listAdmin() {
  await ensureSeededOnce();
  const docs = await ProductOffer.find().sort({ sortOrder: 1, createdAt: 1 }).lean();
  return docs.map(serializeOffer);
}

async function listPublic() {
  await ensureSeededOnce();
  const docs = await ProductOffer.find({ isActive: true }).sort({ sortOrder: 1, createdAt: 1 }).lean();
  return docs.map(serializeOffer);
}

async function getById(id) {
  const offer = await ProductOffer.findById(id).lean();
  if (!offer) throw new ApiError(404, 'Product offer not found');
  return serializeOffer(offer);
}

async function create(payload) {
  const data = sanitizePayload(payload, { partial: false });
  const offer = await ProductOffer.create(data);
  await markSeeded();
  return serializeOffer(offer);
}

async function update(id, payload) {
  const existing = await ProductOffer.findById(id).lean();
  if (!existing) throw new ApiError(404, 'Product offer not found');
  const data = sanitizePayload(payload, { partial: true });
  const nextType = data.discountType ?? existing.discountType ?? 'fixed';
  const nextVal = data.discountValue !== undefined ? data.discountValue : existing.discountValue;
  if (nextType === 'percentage' && Number(nextVal) > 100) {
    throw new ApiError(400, 'Percentage discount must be between 0 and 100');
  }
  const offer = await ProductOffer.findByIdAndUpdate(id, { $set: data }, { new: true, runValidators: true });
  return serializeOffer(offer);
}

async function remove(id) {
  const offer = await ProductOffer.findByIdAndDelete(id);
  if (!offer) throw new ApiError(404, 'Product offer not found');
  await markSeeded();
  return offer;
}

module.exports = {
  listAdmin,
  listPublic,
  getById,
  create,
  update,
  remove,
  resolveOfferRule,
  evaluateAutoOffers,
  resolveDiscountSelection,
};
