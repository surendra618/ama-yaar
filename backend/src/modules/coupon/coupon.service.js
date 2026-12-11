const Coupon = require('./coupon.model');
const Order = require('../order/order.model');
const User = require('../user/user.model');
const { Creator } = require('../creator/creator.model');
const ApiError = require('../../utils/ApiError');

function normalizePhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 10) return '';
  return digits.slice(-10);
}

function buildPhoneMatcher(tenDigits) {
  return new RegExp(`${tenDigits.split('').join('\\D*')}$`);
}

function isWelcomeCode(code) {
  return /^(NEWUSER|WELCOME|FIRST)/i.test(String(code || '').trim());
}

function resolveNewUsersOnly(coupon) {
  if (coupon?.newUsersOnly !== undefined && coupon?.newUsersOnly !== null) {
    return Boolean(coupon.newUsersOnly);
  }
  return isWelcomeCode(coupon?.code);
}

function resolvePerUserLimit(coupon) {
  if (coupon?.perUserLimit !== undefined && coupon?.perUserLimit !== null) {
    const val = Math.max(0, Math.floor(Number(coupon.perUserLimit) || 0));
    if (val === 0 && resolveNewUsersOnly(coupon)) return 1;
    return val;
  }
  // Legacy fallback for existing welcome/new-user coupons created before perUserLimit existed.
  if (isWelcomeCode(coupon?.code)) {
    return 1;
  }
  return 0;
}

function resolveRestrictByPhone(coupon) {
  if (coupon?.restrictByPhone !== undefined && coupon?.restrictByPhone !== null) {
    return Boolean(coupon.restrictByPhone);
  }
  return resolveNewUsersOnly(coupon) || isWelcomeCode(coupon?.code);
}

function buildUsedOrderFilter({ userIds = [], phones = [], code = null } = {}) {
  const paymentOr = [
    { 'paymentInfo.provider': 'cod' },
    { 'paymentInfo.status': { $in: ['paid', 'refunded', 'refund_pending'] } },
  ];
  const filter = {
    status: { $ne: 'cancelled' },
    $and: [{ $or: paymentOr }],
  };
  const identityOr = [];
  if (userIds.length) identityOr.push({ user: { $in: userIds } });
  if (phones.length) {
    identityOr.push({ 'shippingAddress.phone': { $in: phones.map(buildPhoneMatcher) } });
  }
  if (identityOr.length) {
    filter.$and.push({ $or: identityOr });
  }
  if (code) {
    filter.couponCode = String(code).toUpperCase().trim();
  }
  return filter;
}

async function resolveIdentityScope({ userId = null, phone = null, includePhone = false } = {}) {
  const userIds = userId ? [userId] : [];
  const phones = [];
  const seenPhones = new Set();
  const addPhone = (raw) => {
    const norm = normalizePhone(raw);
    if (norm && !seenPhones.has(norm)) {
      seenPhones.add(norm);
      phones.push(norm);
    }
  };

  if (includePhone) {
    addPhone(phone);
    if (userId) {
      const userDoc = await User.findById(userId).select('phone').lean();
      addPhone(userDoc?.phone);
    }
    if (phones.length > 0) {
      const matchers = phones.map(buildPhoneMatcher);
      const matchingUsers = await User.find({ phone: { $in: matchers } }).select('_id').lean();
      const seenIds = new Set(userIds.map((id) => String(id)));
      matchingUsers.forEach((u) => {
        if (u?._id && !seenIds.has(String(u._id))) {
          seenIds.add(String(u._id));
          userIds.push(u._id);
        }
      });
    }
  }

  return { userIds, phones };
}

async function getUserCouponUsageCount(userId, code, { phone = null, includePhone = false } = {}) {
  if ((!userId && !phone) || !code) return 0;
  const { userIds, phones } = await resolveIdentityScope({ userId, phone, includePhone });
  if (!userIds.length && !phones.length) return 0;
  return Order.countDocuments(buildUsedOrderFilter({ userIds, phones, code }));
}

async function hasUserPreviousOrders(userId, { phone = null, includePhone = false } = {}) {
  if (!userId && !phone) return false;
  const { userIds, phones } = await resolveIdentityScope({ userId, phone, includePhone });
  if (!userIds.length && !phones.length) return false;
  return Boolean(await Order.exists(buildUsedOrderFilter({ userIds, phones })));
}

function serializeCoupon(coupon) {
  if (!coupon) return coupon;
  const plain = typeof coupon.toObject === 'function' ? coupon.toObject() : { ...coupon };
  return {
    ...plain,
    perUserLimit: resolvePerUserLimit(plain),
    newUsersOnly: resolveNewUsersOnly(plain),
    restrictByPhone: resolveRestrictByPhone(plain),
  };
}

/**
 * Verify a coupon is valid and eligible for the given user, shipping phone, and subtotal.
 */
async function assertCouponEligible(coupon, { userId = null, phone = null, subtotal = 0, checkMinOrder = true } = {}) {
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

  if (userId || phone) {
    if (userId && (await Creator.exists({ user: userId, couponCode: coupon.code }))) {
      throw new ApiError(400, 'You cannot use your own creator coupon.');
    }

    const includePhone = resolveRestrictByPhone(coupon);
    const newUsersOnly = resolveNewUsersOnly(coupon);

    if (newUsersOnly && (await hasUserPreviousOrders(userId, { phone, includePhone }))) {
      throw new ApiError(400, `Coupon ${coupon.code} is only valid for new users on their first order.`);
    }

    const perUserLimit = resolvePerUserLimit(coupon);
    if (perUserLimit > 0) {
      const usedByUser = await getUserCouponUsageCount(userId, coupon.code, { phone, includePhone });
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
  const [items, creators] = await Promise.all([
    list({ activeOnly: 'true' }),
    Creator.find({}).select('couponCode creatorCode').lean(),
  ]);

  const rules = creatorCouponPatterns(creators);
  const publicItems = items.filter((coupon) => !isCreatorCoupon(coupon.code, rules));

  if (!userId) return publicItems;

  const { userIds: phoneUserIds, phones } = await resolveIdentityScope({ userId, includePhone: true });
  const [accountOrders, phoneOrders] = await Promise.all([
    Order.find(buildUsedOrderFilter({ userIds: [userId] })).select('couponCode').lean(),
    (phoneUserIds.length > 1 || phones.length > 0)
      ? Order.find(buildUsedOrderFilter({ userIds: phoneUserIds, phones })).select('couponCode').lean()
      : Promise.resolve(null),
  ]);

  const countByCode = (orders) => {
    const map = new Map();
    (orders || []).forEach((o) => {
      const code = String(o.couponCode || '').toUpperCase().trim();
      if (code) map.set(code, (map.get(code) || 0) + 1);
    });
    return map;
  };

  const accountCounts = countByCode(accountOrders);
  const phoneCounts = phoneOrders ? countByCode(phoneOrders) : accountCounts;
  const hasAccountPriorOrder = accountOrders.length > 0;
  const hasPhonePriorOrder = phoneOrders ? phoneOrders.length > 0 : hasAccountPriorOrder;

  return publicItems.map((coupon) => {
    const perUserLimit = resolvePerUserLimit(coupon);
    const usePhoneCheck = resolveRestrictByPhone(coupon);
    const usedByUser = (usePhoneCheck ? phoneCounts : accountCounts).get(coupon.code) || 0;
    const limitReached = perUserLimit > 0 && usedByUser >= perUserLimit;
    const newUserBlocked = resolveNewUsersOnly(coupon) && (usePhoneCheck ? hasPhonePriorOrder : hasAccountPriorOrder);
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

async function validateCoupon({ code, cartTotal = 0, userId = null, phone = null }) {
  if (!code) throw new ApiError(400, 'Coupon code is required');

  const coupon = await Coupon.findOne({ code: code.toUpperCase().trim(), isActive: true });
  if (!coupon) throw new ApiError(404, 'Invalid coupon code');

  await assertCouponEligible(coupon, { userId, phone, subtotal: cartTotal, checkMinOrder: true });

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
      newUsersOnly: resolveNewUsersOnly(coupon),
      restrictByPhone: resolveRestrictByPhone(coupon),
    },
    discount: Math.round(discount),
  };
}

function assertCouponRuleIntegrity({ discountType, discountValue = 0, minOrderValue = 0, maxDiscount, startDate, expiryDate }) {
  if (Number(discountValue) < 0) {
    throw new ApiError(400, 'Discount value cannot be negative');
  }
  if (discountType === 'percentage' && Number(discountValue) > 100) {
    throw new ApiError(400, 'Percentage discount must be between 0 and 100');
  }
  if (Number(minOrderValue) < 0) {
    throw new ApiError(400, 'Minimum order value cannot be negative');
  }
  if (maxDiscount !== undefined && maxDiscount !== null && Number(maxDiscount) < 0) {
    throw new ApiError(400, 'Max discount cannot be negative');
  }
  if (startDate && expiryDate && new Date(expiryDate) < new Date(startDate)) {
    throw new ApiError(400, 'Expiry date must be on or after start date');
  }
}

async function create(data) {
  const payload = { ...data };
  payload.code = payload.code.toUpperCase().trim();
  if (payload.perUserLimit !== undefined && payload.perUserLimit !== '') {
    payload.perUserLimit = Math.max(0, Math.floor(Number(payload.perUserLimit) || 0));
  } else {
    payload.perUserLimit = 0;
  }
  payload.newUsersOnly = Boolean(payload.newUsersOnly);
  if (payload.newUsersOnly && payload.perUserLimit === 0) {
    payload.perUserLimit = 1;
  }
  if (payload.restrictByPhone !== undefined) {
    payload.restrictByPhone = Boolean(payload.restrictByPhone);
  } else {
    payload.restrictByPhone = payload.newUsersOnly;
  }
  assertCouponRuleIntegrity(payload);
  const existing = await Coupon.findOne({ code: payload.code });
  if (existing) throw new ApiError(409, 'Coupon with this code already exists');
  return serializeCoupon(await Coupon.create(payload));
}

async function update(id, data) {
  const existing = await Coupon.findById(id);
  if (!existing) throw new ApiError(404, 'Coupon not found');

  const payload = { ...data };
  if (payload.code) payload.code = payload.code.toUpperCase().trim();
  if (payload.perUserLimit !== undefined) {
    payload.perUserLimit = payload.perUserLimit === ''
      ? 0
      : Math.max(0, Math.floor(Number(payload.perUserLimit) || 0));
  }
  if (payload.newUsersOnly !== undefined) {
    payload.newUsersOnly = Boolean(payload.newUsersOnly);
    if (payload.newUsersOnly && (payload.perUserLimit === undefined ? (existing.perUserLimit || 0) === 0 : payload.perUserLimit === 0)) {
      payload.perUserLimit = 1;
    }
  }
  if (payload.restrictByPhone !== undefined) {
    payload.restrictByPhone = Boolean(payload.restrictByPhone);
  }

  assertCouponRuleIntegrity({
    discountType: payload.discountType ?? existing.discountType,
    discountValue: payload.discountValue ?? existing.discountValue,
    minOrderValue: payload.minOrderValue ?? existing.minOrderValue,
    maxDiscount: payload.maxDiscount !== undefined ? payload.maxDiscount : existing.maxDiscount,
    startDate: payload.startDate ?? existing.startDate,
    expiryDate: payload.expiryDate ?? existing.expiryDate,
  });

  const doc = await Coupon.findByIdAndUpdate(id, payload, { new: true, runValidators: true });
  return serializeCoupon(doc);
}

async function remove(id) {
  const doc = await Coupon.findByIdAndDelete(id);
  if (!doc) throw new ApiError(404, 'Coupon not found');
  return doc;
}

/**
 * Atomically claim one use of a coupon without exceeding usageLimit.
 */
async function claimCouponUse(code) {
  const cleanCode = String(code || '').toUpperCase().trim();
  if (!cleanCode) return false;
  const result = await Coupon.updateOne(
    {
      code: cleanCode,
      $or: [
        { usageLimit: { $lte: 0 } },
        { usageLimit: null },
        { usageLimit: { $exists: false } },
        { $expr: { $lt: [{ $ifNull: ['$usedCount', 0] }, '$usageLimit'] } },
      ],
    },
    { $inc: { usedCount: 1 } }
  );
  return result.modifiedCount > 0;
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
  claimCouponUse,
};
