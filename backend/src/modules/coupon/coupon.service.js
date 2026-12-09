const Coupon = require('./coupon.model');
const Order = require('../order/order.model');
const { Creator } = require('../creator/creator.model');
const ApiError = require('../../utils/ApiError');

function resolvePerUserLimit(coupon) {
  if (coupon?.perUserLimit !== undefined && coupon?.perUserLimit !== null) {
    return Math.max(0, Math.floor(Number(coupon.perUserLimit) || 0));
  }
  // Legacy fallback for existing NEWUSER coupons created before perUserLimit existed.
  if (/^NEWUSER/i.test(String(coupon?.code || '').trim())) {
    return 1;
  }
  return 0;
}

function buildUsedOrderFilter(userId, code = null) {
  const filter = {
    user: userId,
    status: { $ne: 'cancelled' },
    $or: [
      { 'paymentInfo.provider': 'cod' },
      { 'paymentInfo.status': { $in: ['paid', 'refunded', 'refund_pending'] } },
      { couponCounted: true },
    ],
  };
  if (code) {
    filter.couponCode = String(code).toUpperCase().trim();
  }
  return filter;
}

async function getUserCouponUsageCount(userId, code) {
  if (!userId || !code) return 0;
  return Order.countDocuments(buildUsedOrderFilter(userId, code));
}

async function hasUserPreviousOrders(userId) {
  if (!userId) return false;
  return Boolean(await Order.exists(buildUsedOrderFilter(userId)));
}

function serializeCoupon(coupon) {
  if (!coupon) return coupon;
  const plain = typeof coupon.toObject === 'function' ? coupon.toObject() : { ...coupon };
  return {
    ...plain,
    perUserLimit: resolvePerUserLimit(plain),
    newUsersOnly: Boolean(plain.newUsersOnly),
  };
}

/**
 * Verify a coupon is valid and eligible for the given user and subtotal.
 */
async function assertCouponEligible(coupon, { userId = null, subtotal = 0, checkMinOrder = true } = {}) {
  if (!coupon || !coupon.isActive) {
    throw new ApiError(400, coupon?.code ? `Coupon ${coupon.code} is no longer active.` : 'Invalid coupon code');
  }

  const now = new Date();
  if ((coupon.startDate && new Date(coupon.startDate) > now) || (coupon.expiryDate && new Date(coupon.expiryDate) < now)) {
    throw new ApiError(400, 'Coupon has expired');
  }

  if (coupon.usageLimit > 0 && coupon.usedCount >= coupon.usageLimit) {
    throw new ApiError(400, 'Coupon usage limit reached');
  }

  if (userId) {
    if (await Creator.exists({ user: userId, couponCode: coupon.code })) {
      throw new ApiError(400, 'You cannot use your own creator coupon.');
    }

    if (coupon.newUsersOnly && (await hasUserPreviousOrders(userId))) {
      throw new ApiError(400, `Coupon ${coupon.code} is only valid for new users on their first order.`);
    }

    const perUserLimit = resolvePerUserLimit(coupon);
    if (perUserLimit > 0) {
      const usedByUser = await getUserCouponUsageCount(userId, coupon.code);
      if (usedByUser >= perUserLimit) {
        throw new ApiError(
          400,
          perUserLimit === 1
            ? `You have already used coupon ${coupon.code}. It can only be used once per user.`
            : `You have reached the ${perUserLimit}-use limit for coupon ${coupon.code}.`
        );
      }
    }
  }

  if (checkMinOrder && coupon.minOrderValue && subtotal < coupon.minOrderValue) {
    throw new ApiError(400, `Minimum order value of ₹${coupon.minOrderValue} required for this coupon`);
  }
}

async function list(query = {}) {
  const { activeOnly, search } = query;
  const filter = {};

  if (activeOnly === 'true') {
    const now = new Date();
    filter.isActive = true;
    filter.startDate = { $lte: now };
    filter.expiryDate = { $gte: now };
  }

  if (search) {
    filter.code = { $regex: search, $options: 'i' };
  }

  const docs = await Coupon.find(filter).sort({ createdAt: -1 }).lean();
  return docs.map(serializeCoupon);
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function creatorCouponPatterns(creators) {
  const exact = new Set();
  const patterns = [];
  creators.forEach((creator) => {
    const couponCode = String(creator.couponCode || '').trim().toUpperCase();
    const creatorCode = String(creator.creatorCode || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (couponCode) exact.add(couponCode);
    if (creatorCode) patterns.push(new RegExp(`^AY${escapeRegex(creatorCode)}(\\d{4,6})?$`));
  });
  return { exact, patterns };
}

function isCreatorCoupon(code, { exact, patterns }) {
  const value = String(code || '').trim().toUpperCase();
  if (!value) return false;
  if (exact.has(value)) return true;
  return patterns.some((pattern) => pattern.test(value));
}

async function listPublicActive(userId = null) {
  const [items, creators, userOrders] = await Promise.all([
    list({ activeOnly: 'true' }),
    Creator.find({}).select('couponCode creatorCode').lean(),
    userId ? Order.find(buildUsedOrderFilter(userId)).select('couponCode').lean() : Promise.resolve([]),
  ]);

  const rules = creatorCouponPatterns(creators);
  const publicItems = items.filter((coupon) => !isCreatorCoupon(coupon.code, rules));

  if (!userId) return publicItems;

  const hasPriorOrder = userOrders.length > 0;
  const userUsageCounts = new Map();
  userOrders.forEach((o) => {
    const code = String(o.couponCode || '').toUpperCase().trim();
    if (code) userUsageCounts.set(code, (userUsageCounts.get(code) || 0) + 1);
  });

  return publicItems.map((coupon) => {
    const perUserLimit = resolvePerUserLimit(coupon);
    const usedByUser = userUsageCounts.get(coupon.code) || 0;
    const limitReached = perUserLimit > 0 && usedByUser >= perUserLimit;
    const newUserBlocked = Boolean(coupon.newUsersOnly) && hasPriorOrder;
    const globalLimitReached = coupon.usageLimit > 0 && coupon.usedCount >= coupon.usageLimit;
    const alreadyUsed = limitReached || newUserBlocked || globalLimitReached;
    let ineligibleReason = null;
    if (limitReached) {
      ineligibleReason = perUserLimit === 1
        ? 'Already used by you'
        : `Used ${usedByUser}/${perUserLimit} times`;
    } else if (newUserBlocked) {
      ineligibleReason = 'First order only';
    } else if (globalLimitReached) {
      ineligibleReason = 'Usage limit reached';
    }
    return {
      ...coupon,
      alreadyUsed,
      ineligibleReason,
    };
  });
}

async function getById(id) {
  const doc = await Coupon.findById(id);
  if (!doc) throw new ApiError(404, 'Coupon not found');
  return serializeCoupon(doc);
}

async function validateCoupon({ code, cartTotal = 0, userId = null }) {
  if (!code) throw new ApiError(400, 'Coupon code is required');

  const coupon = await Coupon.findOne({ code: code.toUpperCase().trim(), isActive: true });
  if (!coupon) throw new ApiError(404, 'Invalid coupon code');

  await assertCouponEligible(coupon, { userId, subtotal: cartTotal, checkMinOrder: true });

  let discount = 0;
  if (coupon.discountType === 'percentage') {
    discount = (cartTotal * coupon.discountValue) / 100;
    if (coupon.maxDiscount) discount = Math.min(discount, coupon.maxDiscount);
  } else if (coupon.discountType === 'fixed') {
    discount = Math.min(cartTotal, coupon.discountValue);
  }

  return {
    valid: true,
    coupon: {
      _id: coupon._id,
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      maxDiscount: coupon.maxDiscount,
      minOrderValue: coupon.minOrderValue,
      perUserLimit: resolvePerUserLimit(coupon),
      newUsersOnly: Boolean(coupon.newUsersOnly),
    },
    discount: Math.round(discount),
  };
}

async function create(data) {
  const payload = { ...data };
  payload.code = payload.code.toUpperCase().trim();
  if (payload.perUserLimit !== undefined && payload.perUserLimit !== '') {
    payload.perUserLimit = Math.max(0, Math.floor(Number(payload.perUserLimit) || 0));
  } else {
    payload.perUserLimit = 0;
  }
  if (payload.newUsersOnly !== undefined) {
    payload.newUsersOnly = Boolean(payload.newUsersOnly);
  }
  const existing = await Coupon.findOne({ code: payload.code });
  if (existing) throw new ApiError(409, 'Coupon with this code already exists');
  return serializeCoupon(await Coupon.create(payload));
}

async function update(id, data) {
  const payload = { ...data };
  if (payload.code) payload.code = payload.code.toUpperCase().trim();
  if (payload.perUserLimit !== undefined) {
    payload.perUserLimit = payload.perUserLimit === ''
      ? 0
      : Math.max(0, Math.floor(Number(payload.perUserLimit) || 0));
  }
  if (payload.newUsersOnly !== undefined) {
    payload.newUsersOnly = Boolean(payload.newUsersOnly);
  }
  const doc = await Coupon.findByIdAndUpdate(id, payload, { new: true, runValidators: true });
  if (!doc) throw new ApiError(404, 'Coupon not found');
  return serializeCoupon(doc);
}

async function remove(id) {
  const doc = await Coupon.findByIdAndDelete(id);
  if (!doc) throw new ApiError(404, 'Coupon not found');
  return doc;
}

module.exports = {
  list,
  listPublicActive,
  getById,
  validateCoupon,
  create,
  update,
  remove,
  assertCouponEligible,
  resolvePerUserLimit,
};
