const bcrypt = require('bcryptjs');
const { Creator, CreatorClick, CommissionTransaction, CreatorPayout } = require('./creator.model');
const Coupon = require('../coupon/coupon.model');
const Order = require('../order/order.model');
const Product = require('../product/product.model');
const User = require('../user/user.model');
const ApiError = require('../../utils/ApiError');
const { sendEmail } = require('../../config/mailer');
const { notifyAdmins } = require('../notification/adminNotifier');
const env = require('../../config/env');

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
          <a href="${env.clientUrl || 'https://www.amayaar.in'}/creator/login" style="display:inline-block;margin-top:12px;padding:10px 18px;background:#111;color:#fff;text-decoration:none;border-radius:6px;font-size:13px;">Check Application Status</a>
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

async function getCreatorDashboard(userId) {
  const creator = await Creator.findOne({ user: userId });
  if (!creator) {
    throw new ApiError(404, 'Creator profile not found.');
  }

  const transactions = await CommissionTransaction.find({ creator: creator._id })
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();

  const payouts = await CreatorPayout.find({ creator: creator._id })
    .sort({ createdAt: -1 })
    .lean();

  const conversionRate = creator.metrics.clicks > 0
    ? ((creator.metrics.orders / creator.metrics.clicks) * 100).toFixed(1)
    : '0.0';

  // Fetch admin-pinned featured products for this creator (if any)
  let featuredProducts = [];
  if (creator.featuredProducts && creator.featuredProducts.length > 0) {
    featuredProducts = await Product.find({
      _id: { $in: creator.featuredProducts },
      isActive: true,
    })
      .select('name slug price mrp images brand category')
      .lean();
  }

  // Fetch top 12 trending products for general deep link generation
  const products = await Product.find({ isActive: true })
    .select('name slug price mrp images brand category')
    .limit(12)
    .lean();

  const couponStatus = await getCreatorCouponStatus(creator);

  return {
    creator,
    couponStatus,
    stats: {
      clicks: creator.metrics.clicks || 0,
      orders: creator.metrics.orders || 0,
      sales: creator.metrics.sales || 0,
      commissionsEarned: creator.metrics.commissionsEarned || 0,
      conversionRate: `${conversionRate}%`,
    },
    wallet: creator.wallet,
    transactions,
    payouts,
    featuredProducts,
    promoProducts: products,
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
  if (!requestedAmount || requestedAmount < 500) {
    throw new ApiError(400, 'Minimum payout request amount is ₹500');
  }

  if (creator.wallet.available < requestedAmount) {
    throw new ApiError(400, `Insufficient available balance. You have ₹${creator.wallet.available} available.`);
  }

  if (!creator.bankDetails?.accountNumber && !creator.bankDetails?.upiId) {
    throw new ApiError(400, 'Please provide your bank account or UPI details before requesting a payout.');
  }

  // Deduct from available and add to pending review
  creator.wallet.available -= requestedAmount;
  await creator.save();

  const payout = await CreatorPayout.create({
    creator: creator._id,
    amount: requestedAmount,
    bankDetails: creator.bankDetails,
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

  return {
    creators,
    pendingCouponRequests,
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

async function reissueCreatorCoupon(creator) {
  if (!creator.couponCode) {
    creator.couponCode = `AY${creator.creatorCode}`;
  }

  const discountValue = Number(creator.customerDiscountRate);
  const safeDiscount = Number.isFinite(discountValue) ? discountValue : 5;
  const now = new Date();
  const expiry = new Date();
  expiry.setFullYear(now.getFullYear() + 2);

  let coupon = await Coupon.findOne({ code: creator.couponCode });
  if (!coupon) {
    coupon = await Coupon.create({
      code: creator.couponCode,
      discountType: 'percentage',
      discountValue: safeDiscount,
      minOrderValue: 499,
      startDate: now,
      expiryDate: expiry,
      isActive: true,
      usageLimit: 0,
    });
  } else {
    coupon.discountType = 'percentage';
    coupon.discountValue = safeDiscount;
    coupon.isActive = true;
    if (!coupon.startDate || coupon.startDate > now) coupon.startDate = now;
    if (!coupon.expiryDate || coupon.expiryDate < now) coupon.expiryDate = expiry;
    if (Number(coupon.usageLimit) > 0 && Number(coupon.usedCount) >= Number(coupon.usageLimit)) {
      coupon.usageLimit = 0;
    }
    await coupon.save();
  }

  creator.couponRequestStatus = 'none';
  creator.couponRequestReason = '';
  await creator.save();
  return coupon;
}

async function fulfillCouponRequestAdmin(id) {
  const creator = await Creator.findById(id);
  if (!creator) throw new ApiError(404, 'Creator not found');
  if (creator.status !== 'approved') {
    throw new ApiError(400, 'Approve this creator before issuing a coupon.');
  }

  const coupon = await reissueCreatorCoupon(creator);

  if (creator.email) {
    sendEmail({
      to: creator.email,
      subject: 'Your AMA-YAAR creator coupon is active again',
      html: `
        <div style="font-family:sans-serif;max-width:520px;margin:auto;padding:20px;color:#111;">
          <p>Hi ${creator.name},</p>
          <p>Your audience discount code <strong>${creator.couponCode}</strong> is active again.</p>
        </div>
      `,
      text: `Hi ${creator.name}, your coupon ${creator.couponCode} is active again.`,
    }).catch(() => {});
  }

  return {
    _id: creator._id,
    couponCode: creator.couponCode,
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

async function syncCreatorCoupon(creator) {
  if (!creator?.couponCode) return;

  const discountValue = Number(creator.customerDiscountRate);
  const safeDiscount = Number.isFinite(discountValue) ? discountValue : 5;
  const existingCoupon = await Coupon.findOne({ code: creator.couponCode });

  if (!existingCoupon) {
    const now = new Date();
    const nextYear = new Date();
    nextYear.setFullYear(now.getFullYear() + 2);

    await Coupon.create({
      code: creator.couponCode,
      description: `Official creator discount code for ${creator.name}`,
      discountType: 'percentage',
      discountValue: safeDiscount,
      minOrderValue: 499,
      startDate: now,
      expiryDate: nextYear,
      isActive: true,
    }).catch((err) => console.warn('Creator coupon create notice:', err.message));
    return;
  }

  existingCoupon.discountType = 'percentage';
  existingCoupon.discountValue = safeDiscount;
  existingCoupon.isActive = true;
  await existingCoupon.save();
}

async function updateCreatorSettingsAdmin(id, { commissionRate, customerDiscountRate }) {
  const creator = await Creator.findById(id);
  if (!creator) throw new ApiError(404, 'Creator not found');

  if (commissionRate === undefined && customerDiscountRate === undefined) {
    throw new ApiError(400, 'Nothing to update');
  }

  if (commissionRate !== undefined) {
    creator.commissionRate = parsePercent(commissionRate, 'Commission rate');
  }
  if (customerDiscountRate !== undefined) {
    creator.customerDiscountRate = parsePercent(customerDiscountRate, 'Customer discount');
  }

  await creator.save();

  if (creator.status === 'approved') {
    await syncCreatorCoupon(creator);
  }

  return creator;
}

async function updateCreatorStatusAdmin(id, { status, rejectionReason, commissionRate, customerDiscountRate }) {
  const creator = await Creator.findById(id);
  if (!creator) throw new ApiError(404, 'Creator not found');

  creator.status = status || creator.status;
  if (rejectionReason !== undefined) creator.rejectionReason = rejectionReason;
  if (commissionRate !== undefined) creator.commissionRate = parsePercent(commissionRate, 'Commission rate');
  if (customerDiscountRate !== undefined) {
    creator.customerDiscountRate = parsePercent(customerDiscountRate, 'Customer discount');
  }

  // If approved, create the audience coupon or update its discount to the saved rate.
  if (status === 'approved') {
    await syncCreatorCoupon(creator);
  }

  await creator.save();

  // Notify Creator & Admin on status change
  const clientBase = env.clientUrl || 'https://www.amayaar.in';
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
          <li><strong>Discount Code:</strong> ${creator.couponCode} (${creator.customerDiscountRate || 5}% off for your audience)</li>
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

async function listPayoutsAdmin(query = {}) {
  const { status, page = 1, limit = 20 } = query;
  const filter = {};
  if (status && status !== 'all') filter.status = status;

  const total = await CreatorPayout.countDocuments(filter);
  const payouts = await CreatorPayout.find(filter)
    .populate('creator', 'name email phone creatorCode wallet')
    .sort({ createdAt: -1 })
    .skip((Number(page) - 1) * Number(limit))
    .limit(Number(limit))
    .lean();

  return {
    payouts,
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

    const isDelivered = order.status === 'delivered';
    const initialStatus = isDelivered ? 'available' : 'pending';

    // Record commission transaction (pending validation until delivery)
    const transaction = await CommissionTransaction.create({
      creator: creator._id,
      order: order._id,
      orderNumber: order.orderNumber,
      eligibleOrderValue,
      commissionRate: rate,
      commissionAmount,
      status: initialStatus,
      attributionType,
      notes: `Attributed from ${attributionType}: ${creatorCode || couponCode}`,
    });

    // Update Creator wallet and metrics
    if (isDelivered) {
      creator.wallet.available = (creator.wallet.available || 0) + commissionAmount;
    } else {
      creator.wallet.pending = (creator.wallet.pending || 0) + commissionAmount;
    }
    creator.metrics.orders += 1;
    creator.metrics.sales += eligibleOrderValue;
    creator.metrics.commissionsEarned += commissionAmount;

    await creator.save();
    return transaction;
  } catch (err) {
    console.error('[attributeOrderCommission] Error:', err.message);
    return null;
  }
}

async function confirmOrderCommission(orderId) {
  try {
    const transaction = await CommissionTransaction.findOne({
      order: orderId,
      status: 'pending',
    });
    if (!transaction) return null;

    const creator = await Creator.findById(transaction.creator);
    if (!creator) return null;

    const amount = transaction.commissionAmount || 0;
    creator.wallet.pending = Math.max(0, (creator.wallet.pending || 0) - amount);
    creator.wallet.available = (creator.wallet.available || 0) + amount;
    transaction.status = 'available';
    transaction.notes = `${transaction.notes || ''} | Validated upon delivery`.trim();

    await creator.save();
    await transaction.save();
    return transaction;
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
    creator.metrics.commissionsEarned = Math.max(0, (creator.metrics.commissionsEarned || amount) - amount);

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
  attributeOrderCommission,
  confirmOrderCommission,
  reverseOrderCommission,
};
