const bcrypt = require('bcryptjs');
const { Creator, CreatorClick, CommissionTransaction, CreatorPayout } = require('./creator.model');
const Coupon = require('../coupon/coupon.model');
const Order = require('../order/order.model');
const Product = require('../product/product.model');
const User = require('../user/user.model');
const ApiError = require('../../utils/ApiError');
const { sendEmail } = require('../../config/mailer');
const { notifyAdmins } = require('../notification/adminNotifier');
const { emitAdminEvent } = require('../../config/socket');
const env = require('../../config/env');
const settingService = require('../setting/setting.service');

const DEFAULT_CREATOR_DISCOUNT = 10;
const DEFAULT_CREATOR_USES = 10;

function creatorDiscount(creator) {
  const value = Number(creator?.customerDiscountRate);
  return Number.isFinite(value) ? value : DEFAULT_CREATOR_DISCOUNT;
}

function creatorCouponUses(creator) {
  const value = Number(creator?.couponUsageLimit);
  if (Number.isInteger(value) && value >= 1) return value;
  return DEFAULT_CREATOR_USES;
}

function couponWindow() {
  const now = new Date();
  const expiry = new Date();
  expiry.setFullYear(now.getFullYear() + 2);
  return { now, expiry };
}

function generateCreatorCode(name) {
  const cleanName = (name || 'CREATOR').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6);
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  return `${cleanName}${randomSuffix}`;
}

function normalizePhone(rawPhone) {
  const trimmed = (rawPhone || '').trim();
  const digitsOnly = trimmed.replace(/\D/g, '');
  return digitsOnly.length > 10 ? digitsOnly.slice(-10) : digitsOnly || trimmed;
}

async function checkCreatorAvailability({ email, phone: rawPhone, password }) {
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanPhone = normalizePhone(rawPhone);

  const creatorOr = [];
  if (cleanEmail) creatorOr.push({ email: cleanEmail });
  if (cleanPhone) creatorOr.push({ phone: cleanPhone });
  if (rawPhone && rawPhone.trim() !== cleanPhone) creatorOr.push({ phone: rawPhone.trim() });

  if (creatorOr.length > 0) {
    const existingCreator = await Creator.findOne({ $or: creatorOr }).select('status email phone').lean();
    if (existingCreator) {
      const statusLabel =
        existingCreator.status === 'approved'
          ? 'already an approved creator'
          : existingCreator.status === 'submitted' || existingCreator.status === 'under_review'
          ? 'already under review'
          : `already registered (${existingCreator.status})`;
      return {
        exists: true,
        status: existingCreator.status,
        message: `A creator with this email or phone is ${statusLabel}. Please sign in to Creator Studio.`,
      };
    }
  }

  const [userByEmail, userByPhone] = await Promise.all([
    cleanEmail ? User.findOne({ email: cleanEmail }).select('+password googleId').lean() : null,
    cleanPhone ? User.findOne({ $or: [{ phone: cleanPhone }, { phone: (rawPhone || '').trim() }] }).select('+password googleId').lean() : null,
  ]);

  if (userByEmail && userByPhone && String(userByEmail._id) !== String(userByPhone._id)) {
    return {
      exists: false,
      conflict: true,
      message: 'This email and phone number belong to two different accounts. Please use matching details or sign in first.',
    };
  }

  const matchedUser = userByEmail || userByPhone;
  if (matchedUser) {
    return {
      exists: false,
      existingCustomer: true,
      hasPassword: !!matchedUser.password,
      isGoogleUser: !!(matchedUser.googleId && !matchedUser.password),
    };
  }

  return { exists: false };
}

async function applyCreator({ userId, payload }) {
  let resolvedUserId = userId;
  if (!resolvedUserId) {
    const email = (payload.email || '').trim().toLowerCase();
    const rawPhone = (payload.phone || '').trim();
    const digitsOnly = rawPhone.replace(/\D/g, '');
    const phone = digitsOnly.length > 10 ? digitsOnly.slice(-10) : digitsOnly || rawPhone;
    const name = (payload.name || '').trim();
    const rawPassword = typeof payload.password === 'string' ? payload.password : '';

    if (!name || !email || !rawPhone) {
      throw new ApiError(400, 'Full name, email, and phone number are required.');
    }

    const [userByEmail, userByPhone] = await Promise.all([
      User.findOne({ email }).select('+password'),
      phone ? User.findOne({ $or: [{ phone }, { phone: rawPhone }] }).select('+password') : null,
    ]);

    if (userByEmail && userByPhone && String(userByEmail._id) !== String(userByPhone._id)) {
      throw new ApiError(
        409,
        'This email and phone number belong to two different accounts. Please sign in first or use matching details.'
      );
    }

    let user = userByEmail || userByPhone;
    if (user) {
      // Existing customer becomes a creator: keep their existing auth credentials
      // (password or Google Sign-In) intact; only set a password if they don't have one yet.
      if (!user.password && !user.googleId && rawPassword) {
        if (rawPassword.length < 6) {
          throw new ApiError(400, 'Password must be at least 6 characters.');
        }
        const salt = await bcrypt.genSalt(10);
        user.password = await bcrypt.hash(rawPassword, salt);
        await user.save();
      }
    } else {
      if (rawPassword && rawPassword.length < 6) {
        throw new ApiError(400, 'Password must be at least 6 characters.');
      }
      let hashedPassword;
      if (rawPassword) {
        const salt = await bcrypt.genSalt(10);
        hashedPassword = await bcrypt.hash(rawPassword, salt);
      }
      user = await User.create({
        name,
        email,
        phone,
        ...(hashedPassword ? { password: hashedPassword } : {}),
        role: 'customer',
      });
    }
    resolvedUserId = user._id;
  }

  let existing = await Creator.findOne({ user: resolvedUserId });
  if (existing) {
    if (existing.status === 'approved') {
      throw new ApiError(400, 'You are already an approved creator!');
    }
    // Update existing pending application without leaking password or unexpected fields
    const { password: _ignoredPassword, status: _ignoredStatus, user: _ignoredUser, ...safeFields } = payload;
    Object.assign(existing, safeFields, { status: 'submitted' });
    await existing.save();
    return existing;
  }

  const creatorCode = generateCreatorCode(payload.name);
  const couponCode = `AY${creatorCode}`;

  const creator = await Creator.create({
    user: resolvedUserId,
    creatorCode,
    couponCode,
    name: payload.name,
    email: payload.email,
    phone: payload.phone,
    ageConfirmed: payload.ageConfirmed !== false,
    instagram: payload.instagram,
    youtube: payload.youtube,
    tiktok: payload.tiktok,
    otherSocial: payload.otherSocial,
    primaryPlatform: payload.primaryPlatform || 'Instagram',
    followerCount: Number(payload.followerCount) || 0,
    contentNiche: payload.contentNiche || 'Streetwear & Fashion',
    audienceLocation: payload.audienceLocation || 'India',
    portfolioUrl: payload.portfolioUrl,
    bio: payload.bio,
    bankDetails: payload.bankDetails || {},
  });

  // Notify Creator & Admins about application submission
  if (creator.email) {
    sendEmail({
      to: creator.email,
      subject: 'We received your AMA-YAAR Creator Application',
      html: `
        <div style="font-family:sans-serif;max-width:520px;margin:auto;padding:20px;color:#111;">
          <h2 style="margin:0 0 12px;">Application Received</h2>
          <p>Hi ${creator.name},</p>
          <p>Thanks for applying to the <strong>AMA-YAAR Creator Program</strong>. Our partnerships team is reviewing your profile and will notify you within 24–48 hours.</p>
          <p style="font-size:13px;color:#555;">Platform: <strong>${creator.primaryPlatform}</strong> &bull; Handle: <strong>${creator.instagram || creator.youtube || creator.otherSocial || 'N/A'}</strong></p>
          <a href="${env.publicClientUrl}/creator/login" style="display:inline-block;margin-top:12px;padding:10px 18px;background:#111;color:#fff;text-decoration:none;border-radius:6px;font-size:13px;">Check Application Status</a>
        </div>
      `,
      text: `Hi ${creator.name}, we received your AMA-YAAR Creator Application and will review it within 24-48 hours.`,
    }).catch(() => {});
  }

  notifyAdmins({
    event: 'newUser',
    subject: `New Creator Application: ${creator.name} (@${creator.instagram || creator.primaryPlatform})`,
    html: `
      <div style="font-family:sans-serif;padding:16px;">
        <h2>New Creator Application</h2>
        <p><strong>Name:</strong> ${creator.name}</p>
        <p><strong>Platform:</strong> ${creator.primaryPlatform} (${creator.followerCount.toLocaleString()} followers)</p>
        <p><strong>Email:</strong> ${creator.email} | <strong>Phone:</strong> ${creator.phone}</p>
        <p><strong>Handle:</strong> ${creator.instagram || creator.youtube || 'N/A'}</p>
        <a href="${env.adminUrl || ''}/creators" style="display:inline-block;margin-top:10px;padding:8px 14px;background:#111;color:#fff;text-decoration:none;border-radius:6px;">Review in Admin</a>
      </div>
    `,
    text: `New Creator application from ${creator.name} (${creator.email})`,
  }).catch(() => {});

  try {
    emitAdminEvent('creator_applied', {
      creatorId: creator._id,
      name: creator.name,
      email: creator.email,
      platform: creator.primaryPlatform,
      handle: creator.instagram || creator.youtube || creator.tiktok || creator.otherSocial || '',
      followerCount: creator.followerCount || 0,
    });
  } catch (_) {}

  return creator;
}

async function getCreatorProfile(userId) {
  const creator = await Creator.findOne({ user: userId }).lean();
  return creator;
}

async function trackClick({ creatorCode, ip, userAgent, sourceUrl, targetUrl }) {
  if (!creatorCode) return null;
  const creator = await Creator.findOne({
    creatorCode: creatorCode.toUpperCase().trim(),
    status: 'approved',
  });
  if (!creator) return null;

  await CreatorClick.create({
    creator: creator._id,
    creatorCode: creator.creatorCode,
    ip,
    userAgent,
    sourceUrl,
    targetUrl,
  });

  await Creator.findByIdAndUpdate(creator._id, {
    $inc: { 'metrics.clicks': 1 },
  });

  const coupon = await Coupon.findOne({ code: creator.couponCode, isActive: true })
    .select('code discountType discountValue minOrderValue')
    .lean();

  const discountType = coupon?.discountType || 'percentage';
  const discountValue = Number(coupon?.discountValue ?? creator.customerDiscountRate) || 0;

  return {
    creatorCode: creator.creatorCode,
    creatorName: creator.name,
    couponCode: coupon?.code || creator.couponCode,
    discountType,
    discountValue,
    discountRate: discountType === 'percentage' ? discountValue : creator.customerDiscountRate || 0,
    minOrderValue: Number(coupon?.minOrderValue) || 0,
  };
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function countCouponsApplied(creator) {
  const creatorCode = String(creator?.creatorCode || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const currentCode = String(creator?.couponCode || '').trim().toUpperCase();
  const matchers = [];
  if (currentCode) matchers.push({ code: currentCode });
  if (creatorCode) {
    matchers.push({ code: new RegExp(`^AY${escapeRegex(creatorCode)}(\\d{4})?$`, 'i') });
  }
  if (!matchers.length) return 0;

  const coupons = await Coupon.find({ $or: matchers }).select('code usedCount').lean();
  if (!coupons.length) return 0;

  const codes = [...new Set(coupons.map((coupon) => String(coupon.code || '').toUpperCase()).filter(Boolean))];
  const ownedByOthers = codes.length
    ? await Creator.find({
      _id: { $ne: creator._id },
      couponCode: { $in: codes },
    }).distinct('couponCode')
    : [];
  const blocked = new Set(ownedByOthers.map((code) => String(code).toUpperCase()));

  return coupons.reduce((total, coupon) => {
    const code = String(coupon.code || '').toUpperCase();
    if (!code || blocked.has(code)) return total;
    return total + (Number(coupon.usedCount) || 0);
  }, 0);
}

async function getCreatorDashboard(userId) {
  const creator = await Creator.findOne({ user: userId });
  if (!creator) {
    throw new ApiError(404, 'Creator profile not found.');
  }

  await releaseDueCommissions(creator._id);
  const settled = await Creator.findById(creator._id);
  const current = settled || creator;

  const transactions = await CommissionTransaction.find({ creator: current._id })
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();

  const payouts = await CreatorPayout.find({ creator: current._id })
    .sort({ createdAt: -1 })
    .lean();

  const conversionRate = current.metrics.clicks > 0
    ? ((current.metrics.orders / current.metrics.clicks) * 100).toFixed(1)
    : '0.0';

  // Fetch admin-pinned featured products for this creator (if any)
  let featuredProducts = [];
  if (current.featuredProducts && current.featuredProducts.length > 0) {
    featuredProducts = await Product.find({
      _id: { $in: current.featuredProducts },
      isActive: true,
    })
      .select('name slug price mrp images brand category')
      .lean();
  }

  // Assigned products are what this creator sells. With none assigned, they can promote the active catalog.
  const catalog = await Product.find({ isActive: true })
    .select('name slug price mrp images brand category')
    .sort({ createdAt: -1 })
    .limit(48)
    .lean();

  const couponStatus = await getCreatorCouponStatus(current);
  const couponsApplied = await countCouponsApplied(current);
  const productStats = await buildCreatorProductStats(current);
  const sellableProducts = getSellableProducts(current, productStats, catalog);

  return {
    creator: current,
    couponStatus,
    stats: {
      clicks: current.metrics.clicks || 0,
      orders: current.metrics.orders || 0,
      sales: current.metrics.sales || 0,
      commissionsEarned: current.metrics.commissionsEarned || 0,
      conversionRate: `${conversionRate}%`,
      couponsApplied,
    },
    wallet: current.wallet,
    minPayoutAmount: creatorMinPayout(current),
    transactions,
    payouts,
    featuredProducts,
    promoProducts: catalog,
    productStats,
    sellableProducts,
  };
}

async function updateFeaturedProductsAdmin(creatorId, productIds) {
  const creator = await Creator.findByIdAndUpdate(
    creatorId,
    { $set: { featuredProducts: productIds } },
    { new: true }
  ).populate('featuredProducts', 'name slug price images');
  if (!creator) throw new ApiError(404, 'Creator not found');
  return creator;
}

async function updateBankDetails(userId, bankDetails) {
  const creator = await Creator.findOneAndUpdate(
    { user: userId },
    { $set: { bankDetails } },
    { new: true }
  );
  if (!creator) throw new ApiError(404, 'Creator not found');
  return creator;
}

async function requestPayout(userId, amount) {
  const creator = await Creator.findOne({ user: userId });
  if (!creator) throw new ApiError(404, 'Creator not found');
  if (creator.status !== 'approved') throw new ApiError(403, 'Creator is not approved');

  const requestedAmount = Number(amount);
  const minimumPayout = creatorMinPayout(creator);
  if (!requestedAmount || requestedAmount < minimumPayout) {
    throw new ApiError(400, `Minimum payout request amount is ₹${minimumPayout}`);
  }

  await releaseDueCommissions(creator._id);
  const payable = await Creator.findById(creator._id);
  if (!payable) throw new ApiError(404, 'Creator not found');

  if (payable.wallet.available < requestedAmount) {
    throw new ApiError(400, `Insufficient available balance. You have ₹${payable.wallet.available} available. Commission stays unpaid until the order is delivered and the return window has ended.`);
  }

  if (!payable.bankDetails?.accountNumber && !payable.bankDetails?.upiId) {
    throw new ApiError(400, 'Please provide your bank account or UPI details before requesting a payout.');
  }

  // Deduct from available and add to pending review
  payable.wallet.available -= requestedAmount;
  await payable.save();

  const payout = await CreatorPayout.create({
    creator: payable._id,
    amount: requestedAmount,
    bankDetails: payable.bankDetails,
    status: 'requested',
  });

  if (creator.email) {
    sendEmail({
      to: creator.email,
      subject: `Payout Request Received: ₹${requestedAmount}`,
      html: `
        <div style="font-family:sans-serif;max-width:520px;margin:auto;padding:20px;color:#111;">
          <h2 style="margin:0 0 12px;">Payout Request Received</h2>
          <p>Hi ${creator.name},</p>
          <p>We received your payout request for <strong>₹${requestedAmount}</strong>. Our finance team will process it shortly to your saved bank/UPI details.</p>
        </div>
      `,
      text: `Hi ${creator.name}, we received your payout request for ₹${requestedAmount}.`,
    }).catch(() => {});
  }

  const pendingPayoutRequests = await countOpenPayoutRequests();
  try {
    emitAdminEvent('payout_requested', {
      payoutId: payout._id,
      amount: requestedAmount,
      name: payable.name,
      creatorCode: payable.creatorCode,
      pendingCount: pendingPayoutRequests,
    });
  } catch (_) {}

  notifyAdmins({
    event: 'newUser',
    subject: `Creator Payout Request: ₹${requestedAmount} by ${creator.name}`,
    html: `
      <div style="font-family:sans-serif;padding:16px;">
        <h3>Creator Payout Request</h3>
        <p><strong>Creator:</strong> ${creator.name} (${creator.creatorCode})</p>
        <p><strong>Amount:</strong> ₹${requestedAmount}</p>
        <p><strong>UPI / Bank:</strong> ${creator.bankDetails.upiId || creator.bankDetails.accountNumber}</p>
      </div>
    `,
    text: `Creator ${creator.name} requested payout of ₹${requestedAmount}`,
  }).catch(() => {});

  return payout;
}

// ----------------- ADMIN CONTROLS -----------------

async function listCreatorsAdmin(query = {}) {
  const { status, search, page = 1, limit = 20 } = query;
  const filter = {};
  if (status === 'coupon_requested') {
    filter.couponRequestStatus = 'pending';
  } else if (status && status !== 'all') {
    filter.status = status;
  }
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
      { creatorCode: { $regex: search, $options: 'i' } },
      { couponCode: { $regex: search, $options: 'i' } },
    ];
  }

  const total = await Creator.countDocuments(filter);
  const creators = await Creator.find(filter)
    .populate('user', 'name email phone avatar')
    .populate('featuredProducts', 'name slug price images')
    .sort({ createdAt: -1 })
    .skip((Number(page) - 1) * Number(limit))
    .limit(Number(limit))
    .lean();

  const codes = creators.map((creator) => creator.couponCode).filter(Boolean);
  const coupons = codes.length
    ? await Coupon.find({ code: { $in: codes } }).select('code isActive startDate expiryDate usageLimit usedCount').lean()
    : [];
  const couponsByCode = new Map(coupons.map((coupon) => [coupon.code, coupon]));
  creators.forEach((creator) => {
    creator.couponStatus = buildCouponStatus(creator, creator.couponCode ? couponsByCode.get(creator.couponCode) : null);
  });

  const pendingCouponRequests = await Creator.countDocuments({ couponRequestStatus: 'pending' });
  const pendingPayoutRequests = await countOpenPayoutRequests();
  const latestPayoutRequest = pendingPayoutRequests ? await latestOpenPayoutRequest() : null;

  return {
    creators,
    pendingCouponRequests,
    pendingPayoutRequests,
    latestPayoutRequest,
    pagination: {
      total,
      page: Number(page),
      limit: Number(limit),
      pages: Math.ceil(total / Number(limit)) || 1,
    },
  };
}

function describeCoupon(coupon) {
  const now = new Date();
  if (!coupon) return 'missing';
  if (coupon.isActive === false) return 'inactive';
  if (coupon.startDate && new Date(coupon.startDate) > now) return 'inactive';
  if (coupon.expiryDate && new Date(coupon.expiryDate) < now) return 'expired';
  if (Number(coupon.usageLimit) > 0 && Number(coupon.usedCount) >= Number(coupon.usageLimit)) return 'inactive';
  return 'active';
}

function couponReasonLabel(state) {
  if (state === 'missing') return 'deleted';
  if (state === 'expired') return 'expired';
  if (state === 'inactive') return 'inactive';
  return 'active';
}

function buildCouponStatus(creator, coupon) {
  const state = describeCoupon(coupon);
  return {
    state,
    label: couponReasonLabel(state),
    code: creator?.couponCode || '',
    requestStatus: creator?.couponRequestStatus || 'none',
    requestReason: creator?.couponRequestReason || '',
    requestedAt: creator?.couponRequestedAt || null,
    expiryDate: coupon?.expiryDate || null,
    usageLimit: Number(coupon?.usageLimit) || 0,
    usedCount: Number(coupon?.usedCount) || 0,
    remaining: Number(coupon?.usageLimit) > 0
      ? Math.max(0, Number(coupon.usageLimit) - Number(coupon.usedCount || 0))
      : null,
  };
}

async function getCreatorCouponStatus(creator) {
  const coupon = creator?.couponCode
    ? await Coupon.findOne({ code: creator.couponCode })
      .select('code isActive startDate expiryDate usageLimit usedCount')
      .lean()
    : null;
  return buildCouponStatus(creator, coupon);
}

async function requestCouponRenewal(userId) {
  const creator = await Creator.findOne({ user: userId });
  if (!creator) throw new ApiError(404, 'Creator profile not found.');
  if (creator.status !== 'approved') {
    throw new ApiError(400, 'Only approved creators can request a coupon.');
  }
  if (creator.couponRequestStatus === 'pending') {
    throw new ApiError(400, 'Your coupon request is already pending with admin.');
  }

  const current = await getCreatorCouponStatus(creator);
  if (current.state === 'active') {
    throw new ApiError(400, 'Your coupon is still active.');
  }

  creator.couponRequestStatus = 'pending';
  creator.couponRequestReason = current.label;
  creator.couponRequestedAt = new Date();
  await creator.save();

  const reasonLabel = current.label;
  notifyAdmins({
    event: 'couponRequest',
    subject: `Creator coupon request: ${creator.name}`,
    html: `
      <div style="font-family:sans-serif;padding:16px;">
        <h2>Creator coupon request</h2>
        <p><strong>${creator.name}</strong> asked for a new coupon because their code is <strong>${reasonLabel}</strong>.</p>
        <p><strong>Email:</strong> ${creator.email}</p>
        <p><strong>Code:</strong> ${creator.couponCode || 'Not set'}</p>
        <p>The request is pending in the admin creators list.</p>
        <a href="${env.adminUrl || ''}/creators" style="display:inline-block;margin-top:10px;padding:8px 14px;background:#111;color:#fff;text-decoration:none;border-radius:6px;">Review in Admin</a>
      </div>
    `,
    text: `${creator.name} (${creator.email}) requested a new coupon because theirs is ${reasonLabel}.`,
  }).catch(() => {});

  if (creator.email) {
    sendEmail({
      to: creator.email,
      subject: 'We received your AMA-YAAR coupon request',
      html: `
        <div style="font-family:sans-serif;max-width:520px;margin:auto;padding:20px;color:#111;">
          <p>Hi ${creator.name},</p>
          <p>We received your request for a new audience coupon because your current code is <strong>${reasonLabel}</strong>. It is pending with our team.</p>
        </div>
      `,
      text: `Hi ${creator.name}, we received your coupon request. It is pending with our team.`,
    }).catch(() => {});
  }

  return { couponStatus: await getCreatorCouponStatus(creator) };
}

async function generateFreshCouponCode(creator) {
  const base = `AY${String(creator.creatorCode || 'CREATOR').replace(/[^A-Z0-9]/g, '')}`.slice(0, 16);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = `${base}${Math.floor(1000 + Math.random() * 9000)}`;
    const [couponHit, creatorHit] = await Promise.all([
      Coupon.findOne({ code }).select('_id').lean(),
      Creator.findOne({ couponCode: code, _id: { $ne: creator._id } }).select('_id').lean(),
    ]);
    if (!couponHit && !creatorHit) return code;
  }
  return `${base}${Date.now().toString().slice(-6)}`;
}

async function createCreatorCoupon(creator, code) {
  const { now, expiry } = couponWindow();
  return Coupon.create({
    code,
    discountType: 'percentage',
    discountValue: creatorDiscount(creator),
    minOrderValue: 499,
    startDate: now,
    expiryDate: expiry,
    isActive: true,
    usageLimit: creatorCouponUses(creator),
    usedCount: 0,
  });
}

async function issueNewCreatorCoupon(creator) {
  const previousCode = creator.couponCode;
  const code = await generateFreshCouponCode(creator);
  if (previousCode && previousCode !== code) {
    await Coupon.updateOne({ code: previousCode }, { $set: { isActive: false } });
  }
  const coupon = await createCreatorCoupon(creator, code);
  creator.couponCode = code;
  creator.couponRequestStatus = 'none';
  creator.couponRequestReason = '';
  await creator.save();
  return coupon;
}

async function fulfillCouponRequestAdmin(id, { couponUsageLimit, customerDiscountRate } = {}) {
  const creator = await Creator.findById(id);
  if (!creator) throw new ApiError(404, 'Creator not found');
  if (creator.status !== 'approved') {
    throw new ApiError(400, 'Approve this creator before issuing a coupon.');
  }

  if (couponUsageLimit !== undefined) {
    creator.couponUsageLimit = parseUses(couponUsageLimit);
  }
  if (customerDiscountRate !== undefined) {
    creator.customerDiscountRate = parsePercent(customerDiscountRate, 'Customer discount');
  }

  const coupon = await issueNewCreatorCoupon(creator);
  const uses = creatorCouponUses(creator);

  if (creator.email) {
    sendEmail({
      to: creator.email,
      subject: 'Your new AMA-YAAR creator coupon is ready',
      html: `
        <div style="font-family:sans-serif;max-width:520px;margin:auto;padding:20px;color:#111;">
          <p>Hi ${creator.name},</p>
          <p>Your coupon request is approved. Your new audience code is <strong>${creator.couponCode}</strong>.</p>
          <p>It gives <strong>${creatorDiscount(creator)}% off</strong> and can be used <strong>${uses}</strong> time${uses === 1 ? '' : 's'}.</p>
        </div>
      `,
      text: `Hi ${creator.name}, your new coupon is ${creator.couponCode}. It gives ${creatorDiscount(creator)}% off and can be used ${uses} times.`,
    }).catch(() => {});
  }

  return {
    _id: creator._id,
    couponCode: creator.couponCode,
    couponUsageLimit: uses,
    customerDiscountRate: creator.customerDiscountRate,
    couponRequestStatus: 'none',
    couponRequestReason: '',
    couponStatus: buildCouponStatus(creator, coupon.toObject()),
  };
}

function parsePercent(value, label) {
  const rate = Number(value);
  if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
    throw new ApiError(400, `${label} must be between 0 and 100`);
  }
  return rate;
}

function parsePayoutMinimum(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 1) {
    throw new ApiError(400, 'Minimum payout must be at least ₹1');
  }
  return Math.round(amount);
}

function creatorMinPayout(creator) {
  const amount = Number(creator?.minPayoutAmount);
  return Number.isFinite(amount) && amount >= 1 ? Math.round(amount) : 500;
}

function parseUses(value) {
  const uses = Number(value);
  if (!Number.isInteger(uses) || uses < 1 || uses > 100000) {
    throw new ApiError(400, 'Coupon uses must be a whole number of at least 1');
  }
  return uses;
}

async function syncCreatorCoupon(creator, { updateUses = false } = {}) {
  if (!creator?.couponCode) {
    creator.couponCode = `AY${creator.creatorCode}`;
  }

  const existingCoupon = await Coupon.findOne({ code: creator.couponCode });

  if (!existingCoupon) {
    await createCreatorCoupon(creator, creator.couponCode).catch((err) => console.warn('Creator coupon create notice:', err.message));
    return;
  }

  const { now, expiry } = couponWindow();
  existingCoupon.discountType = 'percentage';
  existingCoupon.discountValue = creatorDiscount(creator);
  existingCoupon.isActive = true;
  if (!existingCoupon.startDate || existingCoupon.startDate > now) existingCoupon.startDate = now;
  if (!existingCoupon.expiryDate || existingCoupon.expiryDate < now) existingCoupon.expiryDate = expiry;
  if (updateUses || !(Number(existingCoupon.usageLimit) > 0)) {
    existingCoupon.usageLimit = creatorCouponUses(creator);
  }
  await existingCoupon.save();
}

async function updateCreatorSettingsAdmin(id, { commissionRate, customerDiscountRate, couponUsageLimit, minPayoutAmount }) {
  const creator = await Creator.findById(id);
  if (!creator) throw new ApiError(404, 'Creator not found');

  if (
    commissionRate === undefined
    && customerDiscountRate === undefined
    && couponUsageLimit === undefined
    && minPayoutAmount === undefined
  ) {
    throw new ApiError(400, 'Nothing to update');
  }

  if (commissionRate !== undefined) {
    creator.commissionRate = parsePercent(commissionRate, 'Commission rate');
  }
  if (customerDiscountRate !== undefined) {
    creator.customerDiscountRate = parsePercent(customerDiscountRate, 'Customer discount');
  }
  if (couponUsageLimit !== undefined) {
    creator.couponUsageLimit = parseUses(couponUsageLimit);
  }
  if (minPayoutAmount !== undefined) {
    creator.minPayoutAmount = parsePayoutMinimum(minPayoutAmount);
  }

  await creator.save();

  if (creator.status === 'approved') {
    await syncCreatorCoupon(creator, { updateUses: couponUsageLimit !== undefined });
  }

  return creator;
}

async function updateCreatorStatusAdmin(id, { status, rejectionReason, commissionRate, customerDiscountRate, couponUsageLimit }) {
  const creator = await Creator.findById(id);
  if (!creator) throw new ApiError(404, 'Creator not found');

  creator.status = status || creator.status;
  if (rejectionReason !== undefined) creator.rejectionReason = rejectionReason;
  if (commissionRate !== undefined) creator.commissionRate = parsePercent(commissionRate, 'Commission rate');
  if (customerDiscountRate !== undefined) {
    creator.customerDiscountRate = parsePercent(customerDiscountRate, 'Customer discount');
  }
  if (couponUsageLimit !== undefined) {
    creator.couponUsageLimit = parseUses(couponUsageLimit);
  }

  // If approved, create the audience coupon or update its discount and uses.
  if (status === 'approved') {
    await syncCreatorCoupon(creator, { updateUses: couponUsageLimit !== undefined });
  }

  await creator.save();

  // Notify Creator & Admin on status change
  const clientBase = env.publicClientUrl;
  if (creator.email && status) {
    let subject = `AMA-YAAR Creator Application Update: ${status}`;
    let bodyHtml = `<p>Hi ${creator.name}, your creator application status is now <strong>${status}</strong>.</p>`;

    if (status === 'approved') {
      subject = "You're Approved! Welcome to AMA-YAAR Creator Studio";
      bodyHtml = `
        <h2 style="margin:0 0 12px;">Welcome to AMA-YAAR Creators!</h2>
        <p>Hi ${creator.name},</p>
        <p>Your creator application has been <strong>approved</strong>. Your tracking link and audience discount code are now active:</p>
        <ul style="font-size:13px;line-height:1.7;">
          <li><strong>Referral Link:</strong> ${clientBase}?ref=${creator.creatorCode}</li>
          <li><strong>Discount Code:</strong> ${creator.couponCode} (${creatorDiscount(creator)}% off, ${creatorCouponUses(creator)} uses)</li>
          <li><strong>Commission Rate:</strong> ${creator.commissionRate || 10}% on eligible sales</li>
        </ul>
        <a href="${clientBase}/creator/login" style="display:inline-block;margin-top:12px;padding:10px 18px;background:#111;color:#fff;text-decoration:none;border-radius:6px;font-size:13px;">Open Creator Studio</a>
      `;
    } else if (status === 'under_review') {
      subject = 'Your AMA-YAAR Creator Application is Under Review';
      bodyHtml = `
        <h2 style="margin:0 0 12px;">Application Under Review</h2>
        <p>Hi ${creator.name},</p>
        <p>Our partnerships team is currently reviewing your creator profile. We will email you once a decision is made.</p>
      `;
    } else if (status === 'rejected') {
      subject = 'Update on Your AMA-YAAR Creator Application';
      bodyHtml = `
        <h2 style="margin:0 0 12px;">Application Not Approved</h2>
        <p>Hi ${creator.name},</p>
        <p>${creator.rejectionReason || 'Unfortunately, your creator application was not approved at this time. You can update your profile and reapply anytime.'}</p>
        <a href="${clientBase}/pages/creator-application" style="display:inline-block;margin-top:12px;padding:10px 18px;background:#111;color:#fff;text-decoration:none;border-radius:6px;font-size:13px;">Update &amp; Reapply</a>
      `;
    } else if (status === 'suspended') {
      subject = 'Your AMA-YAAR Creator Account is Suspended';
      bodyHtml = `
        <h2 style="margin:0 0 12px;">Creator Access Suspended</h2>
        <p>Hi ${creator.name},</p>
        <p>${creator.rejectionReason || 'Your creator account has been suspended. Please contact our support team for details.'}</p>
      `;
    }

    sendEmail({
      to: creator.email,
      subject,
      html: `<div style="font-family:sans-serif;max-width:520px;margin:auto;padding:20px;color:#111;">${bodyHtml}</div>`,
      text: `Hi ${creator.name}, your AMA-YAAR Creator status is now: ${status}.`,
    }).catch(() => {});
  }

  if (status) {
    notifyAdmins({
      event: 'newUser',
      subject: `Creator Status Updated: ${creator.name} (${status})`,
      html: `<div style="font-family:sans-serif;padding:16px;"><p>Creator <strong>${creator.name}</strong> (${creator.email}) status changed to <strong>${status}</strong>.</p></div>`,
      text: `Creator ${creator.name} status changed to ${status}`,
    }).catch(() => {});
  }

  return creator;
}

const OPEN_PAYOUT_STATUSES = ['requested', 'under_review', 'approved', 'processing'];

function countOpenPayoutRequests() {
  return CreatorPayout.countDocuments({ status: { $in: OPEN_PAYOUT_STATUSES } });
}

function latestOpenPayoutRequest() {
  return CreatorPayout.findOne({ status: { $in: OPEN_PAYOUT_STATUSES } })
    .sort({ createdAt: -1 })
    .populate('creator', 'name creatorCode')
    .select('amount status createdAt creator')
    .lean();
}

async function listPayoutsAdmin(query = {}) {
  const { status, page = 1, limit = 20 } = query;
  const filter = {};
  if (status && status !== 'all') filter.status = status;

  const total = await CreatorPayout.countDocuments(filter);
  const pendingPayoutRequests = await countOpenPayoutRequests();
  const latestPayoutRequest = pendingPayoutRequests ? await latestOpenPayoutRequest() : null;
  const payouts = await CreatorPayout.find(filter)
    .populate('creator', 'name email phone creatorCode wallet')
    .sort({ createdAt: -1 })
    .skip((Number(page) - 1) * Number(limit))
    .limit(Number(limit))
    .lean();

  return {
    payouts,
    pendingPayoutRequests,
    latestPayoutRequest,
    pagination: {
      total,
      page: Number(page),
      limit: Number(limit),
      pages: Math.ceil(total / Number(limit)) || 1,
    },
  };
}

async function processPayoutAdmin(payoutId, { status, paymentReference, adminNotes }) {
  const payout = await CreatorPayout.findById(payoutId);
  if (!payout) throw new ApiError(404, 'Payout not found');

  const creator = await Creator.findById(payout.creator);
  if (!creator) throw new ApiError(404, 'Associated creator not found');

  payout.status = status;
  if (paymentReference) payout.paymentReference = paymentReference;
  if (adminNotes) payout.adminNotes = adminNotes;

  if (status === 'paid') {
    payout.processedAt = new Date();
    creator.wallet.paid += payout.amount;
  } else if (status === 'rejected' || status === 'failed') {
    // Refund back to available balance
    creator.wallet.available += payout.amount;
  }

  await creator.save();
  await payout.save();

  if (creator.email) {
    const isPaid = status === 'paid';
    sendEmail({
      to: creator.email,
      subject: isPaid
        ? `Payout Sent: ₹${payout.amount} from AMA-YAAR`
        : `Payout Update (${status}): ₹${payout.amount}`,
      html: `
        <div style="font-family:sans-serif;max-width:520px;margin:auto;padding:20px;color:#111;">
          <h2 style="margin:0 0 12px;">${isPaid ? 'Payout Processed' : 'Payout Status Update'}</h2>
          <p>Hi ${creator.name},</p>
          <p>${
            isPaid
              ? `Your payout of <strong>₹${payout.amount}</strong> has been marked as paid.${paymentReference ? ` Reference: <strong>${paymentReference}</strong>.` : ''}`
              : `Your payout request of <strong>₹${payout.amount}</strong> was marked as <strong>${status}</strong> and returned to your available wallet balance.`
          }</p>
          ${adminNotes ? `<p style="font-size:13px;color:#555;">Note: ${adminNotes}</p>` : ''}
        </div>
      `,
      text: `Hi ${creator.name}, your payout of ₹${payout.amount} is now ${status}.`,
    }).catch(() => {});
  }

  notifyAdmins({
    event: 'newUser',
    subject: `Creator Payout ${status}: ₹${payout.amount} (${creator.name})`,
    html: `<div style="font-family:sans-serif;padding:16px;"><p>Payout of <strong>₹${payout.amount}</strong> for <strong>${creator.name}</strong> was marked as <strong>${status}</strong>.</p></div>`,
    text: `Creator payout ₹${payout.amount} for ${creator.name} marked as ${status}.`,
  }).catch(() => {});

  return payout;
}

// ----------------- HOOK FOR ORDERS -----------------

const CLOSED_ORDER_STATUSES = ['cancelled', 'returned', 'refunded'];

function deliveredAtOf(order) {
  const history = Array.isArray(order?.statusHistory) ? order.statusHistory : [];
  const hit = [...history].reverse().find((entry) => entry?.status === 'delivered' && entry.at);
  if (hit) return new Date(hit.at);
  if (order?.status === 'delivered') return new Date(order.updatedAt || order.createdAt || Date.now());
  return null;
}

async function returnWindowDays(order) {
  let fallback = 7;
  try {
    const settings = await settingService.getDeliverySettings();
    if (settings?.exchangePolicyEnabled === false) return 0;
    const configured = Number(settings?.exchangeDays);
    if (Number.isFinite(configured) && configured >= 0) fallback = configured;
  } catch (_) {}

  const ids = (order?.items || []).map((item) => item.product).filter(Boolean);
  if (!ids.length) return fallback;
  const products = await Product.find({ _id: { $in: ids } }).select('exchangeDays').lean();
  const specific = products
    .map((product) => Number(product.exchangeDays))
    .filter((days) => Number.isFinite(days) && days >= 0);
  if (!specific.length) return fallback;
  return Math.max(fallback, ...specific);
}

function moveWallet(creator, from, to, amount) {
  if (!amount || from === to) return;
  if (from === 'available') creator.wallet.available = Math.max(0, (creator.wallet.available || 0) - amount);
  if (from === 'pending') creator.wallet.pending = Math.max(0, (creator.wallet.pending || 0) - amount);
  if (from === 'approved') creator.wallet.approved = Math.max(0, (creator.wallet.approved || 0) - amount);
  if (to === 'available') creator.wallet.available = (creator.wallet.available || 0) + amount;
  if (to === 'pending') creator.wallet.pending = (creator.wallet.pending || 0) + amount;
}

function walletBucket(status) {
  if (status === 'available') return 'available';
  if (status === 'approved') return 'approved';
  return 'pending';
}

function markUnearned(creator, transaction) {
  if (transaction.earned === false) return;
  creator.metrics.commissionsEarned = Math.max(
    0,
    (creator.metrics.commissionsEarned || 0) - (transaction.commissionAmount || 0)
  );
  transaction.earned = false;
}

function markEarned(creator, transaction) {
  if (transaction.earned !== true) {
    if (transaction.earned === false) {
      creator.metrics.commissionsEarned = (creator.metrics.commissionsEarned || 0) + (transaction.commissionAmount || 0);
    }
    transaction.earned = true;
  }
}

async function syncCommissionTransaction(transaction) {
  if (!transaction || transaction.status === 'reversed' || transaction.status === 'paid') return transaction;

  const order = await Order.findById(transaction.order)
    .select('status statusHistory items updatedAt createdAt')
    .lean();
  if (!order) return transaction;

  if (CLOSED_ORDER_STATUSES.includes(order.status)) {
    return reverseOrderCommission(order._id, `Order ${order.status}`);
  }

  const creator = await Creator.findById(transaction.creator);
  if (!creator) return transaction;

  const deliveredAt = order.status === 'delivered' ? deliveredAtOf(order) : null;
  let availableAt = null;
  let shouldEarn = false;
  if (deliveredAt) {
    const days = await returnWindowDays(order);
    availableAt = new Date(deliveredAt.getTime() + days * 24 * 60 * 60 * 1000);
    shouldEarn = Date.now() >= availableAt.getTime();
  }

  transaction.availableAt = availableAt;
  const amount = transaction.commissionAmount || 0;
  const bucket = walletBucket(transaction.status);

  if (shouldEarn) {
    if (bucket !== 'available') moveWallet(creator, bucket, 'available', amount);
    markEarned(creator, transaction);
    transaction.status = 'available';
  } else if (transaction.status === 'available' && transaction.earned !== true && (creator.wallet.available || 0) >= amount) {
    moveWallet(creator, 'available', 'pending', amount);
    markUnearned(creator, transaction);
    transaction.status = 'pending';
  } else if (transaction.status === 'available') {
    if (transaction.earned !== false) transaction.earned = true;
  } else {
    if (bucket !== 'pending') moveWallet(creator, bucket, 'pending', amount);
    markUnearned(creator, transaction);
    transaction.status = 'pending';
  }

  await creator.save();
  await transaction.save();
  return transaction;
}

async function releaseDueCommissions(creatorId) {
  const filter = { status: { $in: ['pending', 'approved', 'available'] } };
  if (creatorId) filter.creator = creatorId;
  const transactions = await CommissionTransaction.find(filter);
  for (const transaction of transactions) {
    try {
      await syncCommissionTransaction(transaction);
    } catch (err) {
      console.error('[releaseDueCommissions] Error:', err.message);
    }
  }
}

function linesFromOrder(order, commissionAmount) {
  const grouped = new Map();
  for (const item of order?.items || []) {
    if (!item?.product) continue;
    const id = String(item.product);
    const quantity = Number(item.quantity) || 0;
    const gross = (Number(item.price) || 0) * quantity;
    const prev = grouped.get(id) || {
      product: item.product,
      name: item.name || 'Product',
      quantity: 0,
      gross: 0,
    };
    prev.quantity += quantity;
    prev.gross += gross;
    grouped.set(id, prev);
  }

  const groups = [...grouped.values()];
  const grossTotal = groups.reduce((sum, line) => sum + line.gross, 0);
  const net = Math.max(0, Number(order?.subtotal || grossTotal) - Number(order?.couponDiscount || 0));
  const commissionTotal = Math.max(0, Math.round(Number(commissionAmount) || 0));
  let assignedCommission = 0;

  return groups.map((line, index) => {
    const share = grossTotal > 0 ? line.gross / grossTotal : (groups.length ? 1 / groups.length : 0);
    const commission = index === groups.length - 1
      ? Math.max(0, commissionTotal - assignedCommission)
      : Math.round(commissionTotal * share);
    assignedCommission += commission;
    return {
      product: line.product,
      name: line.name,
      quantity: line.quantity,
      sales: Math.round(net * share),
      commissionAmount: commission,
    };
  });
}

function emptyProductStat() {
  return { orders: 0, units: 0, sales: 0, commission: 0 };
}

async function buildCreatorProductStats(creator) {
  const transactions = await CommissionTransaction.find({
    creator: creator._id,
    status: { $ne: 'reversed' },
  }).select('order products commissionAmount').lean();

  const missingOrderIds = transactions
    .filter((tx) => (!tx.products || tx.products.length === 0) && tx.order)
    .map((tx) => tx.order);
  const orders = missingOrderIds.length
    ? await Order.find({ _id: { $in: missingOrderIds } }).select('items subtotal couponDiscount').lean()
    : [];
  const ordersById = new Map(orders.map((order) => [String(order._id), order]));
  const totals = new Map();

  const addLine = (line) => {
    if (!line?.product) return;
    const id = String(line.product);
    const current = totals.get(id) || emptyProductStat();
    current.orders += 1;
    current.units += Number(line.quantity) || 0;
    current.sales += Number(line.sales) || 0;
    current.commission += Number(line.commissionAmount) || 0;
    totals.set(id, current);
  };

  transactions.forEach((tx) => {
    const lines = tx.products?.length
      ? tx.products
      : linesFromOrder(ordersById.get(String(tx.order)), tx.commissionAmount);
    lines.forEach(addLine);
  });

  const assignedIds = (creator.featuredProducts || []).map((item) => String(item?._id || item));
  const productIds = [...new Set([...totals.keys(), ...assignedIds])];
  const productDocs = productIds.length
    ? await Product.find({ _id: { $in: productIds } }).select('name slug price mrp images brand category isActive').lean()
    : [];

  return productDocs.map((product) => {
    const stat = totals.get(String(product._id)) || emptyProductStat();
    return {
      ...product,
      assigned: assignedIds.includes(String(product._id)),
      ...stat,
    };
  }).sort((a, b) => b.sales - a.sales || String(a.name || '').localeCompare(String(b.name || '')));
}

function getSellableProducts(creator, productStats, catalog) {
  const assigned = productStats.filter((product) => product.assigned);
  if ((creator.featuredProducts || []).length > 0) return assigned;

  const byId = new Map(productStats.map((product) => [String(product._id), product]));
  const merged = catalog.map((product) => ({
    ...product,
    ...emptyProductStat(),
    ...(byId.get(String(product._id)) || {}),
    assigned: false,
  }));
  const extras = productStats.filter((product) => (
    product.orders > 0 && !merged.some((item) => String(item._id) === String(product._id))
  ));
  return [...extras, ...merged];
}

async function getCreatorProductStatsAdmin(id) {
  const creator = await Creator.findById(id);
  if (!creator) throw new ApiError(404, 'Creator not found');
  const products = await buildCreatorProductStats(creator);
  return { products };
}

async function attributeOrderCommission({ order, creatorCode, couponCode }) {
  try {
    if (!order || order.status === 'cancelled') return null;

    // Prevent duplicate commission attribution for the same order
    const existingTx = await CommissionTransaction.findOne({ order: order._id });
    if (existingTx) return existingTx;

    let creator = null;
    let attributionType = 'link';

    if (creatorCode) {
      creator = await Creator.findOne({
        creatorCode: String(creatorCode).toUpperCase().trim(),
        status: 'approved',
      });
    }

    if (!creator && couponCode) {
      creator = await Creator.findOne({
        couponCode: String(couponCode).toUpperCase().trim(),
        status: 'approved',
      });
      if (creator) attributionType = 'coupon';
    }

    if (!creator) return null;

    // Eligible order value is net subtotal (excluding shipping and taxes)
    const eligibleOrderValue = Math.max(0, (order.subtotal || 0) - (order.couponDiscount || 0));
    const rate = creator.commissionRate || 10;
    const commissionAmount = Math.round((eligibleOrderValue * rate) / 100);

    if (commissionAmount <= 0) return null;

    // Money is tracked, but it is not earned until delivery and the return window.
    const transaction = await CommissionTransaction.create({
      creator: creator._id,
      order: order._id,
      orderNumber: order.orderNumber,
      eligibleOrderValue,
      commissionRate: rate,
      commissionAmount,
      status: 'pending',
      earned: false,
      attributionType,
      notes: `Attributed from ${attributionType}: ${creatorCode || couponCode}`,
      products: linesFromOrder(order, commissionAmount),
    });

    creator.wallet.pending = (creator.wallet.pending || 0) + commissionAmount;
    creator.metrics.orders += 1;
    creator.metrics.sales += eligibleOrderValue;

    await creator.save();
    return syncCommissionTransaction(transaction);
  } catch (err) {
    console.error('[attributeOrderCommission] Error:', err.message);
    return null;
  }
}

async function confirmOrderCommission(orderId) {
  try {
    const transaction = await CommissionTransaction.findOne({
      order: orderId,
      status: { $in: ['pending', 'approved', 'available'] },
    });
    if (!transaction) return null;
    return syncCommissionTransaction(transaction);
  } catch (err) {
    console.error('[confirmOrderCommission] Error:', err.message);
    return null;
  }
}

async function reverseOrderCommission(orderId, reason = 'Order cancelled or returned') {
  try {
    const transaction = await CommissionTransaction.findOne({
      order: orderId,
      status: { $in: ['pending', 'approved', 'available'] },
    });
    if (!transaction) return null;

    const creator = await Creator.findById(transaction.creator);
    if (!creator) return null;

    const amount = transaction.commissionAmount || 0;
    if (transaction.status === 'available') {
      creator.wallet.available = Math.max(0, (creator.wallet.available || 0) - amount);
    } else if (transaction.status === 'pending') {
      creator.wallet.pending = Math.max(0, (creator.wallet.pending || 0) - amount);
    } else if (transaction.status === 'approved') {
      creator.wallet.approved = Math.max(0, (creator.wallet.approved || 0) - amount);
    }

    creator.wallet.reversed = (creator.wallet.reversed || 0) + amount;
    creator.metrics.orders = Math.max(0, (creator.metrics.orders || 1) - 1);
    creator.metrics.sales = Math.max(0, (creator.metrics.sales || transaction.eligibleOrderValue) - transaction.eligibleOrderValue);
    if (transaction.earned !== false) {
      creator.metrics.commissionsEarned = Math.max(0, (creator.metrics.commissionsEarned || amount) - amount);
    }
    transaction.earned = false;

    transaction.status = 'reversed';
    transaction.notes = `${transaction.notes || ''} | Reversed: ${reason}`.trim();

    await creator.save();
    await transaction.save();
    return transaction;
  } catch (err) {
    console.error('[reverseOrderCommission] Error:', err.message);
    return null;
  }
}

module.exports = {
  checkCreatorAvailability,
  applyCreator,
  getCreatorProfile,
  trackClick,
  getCreatorDashboard,
  updateBankDetails,
  requestPayout,
  listCreatorsAdmin,
  requestCouponRenewal,
  fulfillCouponRequestAdmin,
  updateCreatorSettingsAdmin,
  updateCreatorStatusAdmin,
  listPayoutsAdmin,
  processPayoutAdmin,
  updateFeaturedProductsAdmin,
  getCreatorProductStatsAdmin,
  attributeOrderCommission,
  confirmOrderCommission,
  reverseOrderCommission,
};
