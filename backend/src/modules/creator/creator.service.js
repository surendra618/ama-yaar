const { Creator, CreatorClick, CommissionTransaction, CreatorPayout } = require('./creator.model');
const Coupon = require('../coupon/coupon.model');
const Order = require('../order/order.model');
const Product = require('../product/product.model');
const User = require('../user/user.model');
const ReturnRequest = require('../returnRequest/returnRequest.model');
const ApiError = require('../../utils/ApiError');
const { sendEmail, isPlaceholderEmail } = require('../../config/mailer');
const { notifyAdmins } = require('../notification/adminNotifier');
const { emitAdminEvent } = require('../../config/socket');
const env = require('../../config/env');
const settingService = require('../setting/setting.service');

const DEFAULT_CREATOR_DISCOUNT = 10;
const DEFAULT_CREATOR_USES = 10;
const DEFAULT_COMMISSION_RATE = 10;
const DAY_MS = 24 * 60 * 60 * 1000;
const CLICK_DEDUPE_MS = 30 * 60 * 1000;
const ADMIN_STATUSES = ['under_review', 'approved', 'rejected', 'suspended'];
// Returns still in progress: commission stays on hold until they are settled.
const OPEN_RETURN_STATUSES = ['requested', 'approved', 'picked_up'];

// Fields an applicant may set on their own application. Everything else
// (wallet, rates, codes, status, metrics) is admin- or system-owned.
const TEXT_LIMITS = {
  name: 100,
  instagram: 200,
  youtube: 200,
  tiktok: 200,
  otherSocial: 200,
  primaryPlatform: 50,
  contentNiche: 100,
  audienceLocation: 100,
  portfolioUrl: 300,
  bio: 1000,
};

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

function sameId(a, b) {
  return Boolean(a && b) && String(a?._id || a) === String(b?._id || b);
}

function pickApplicationFields(payload = {}) {
  const fields = {};
  Object.entries(TEXT_LIMITS).forEach(([key, max]) => {
    if (payload[key] === undefined || payload[key] === null) return;
    fields[key] = String(payload[key]).trim().slice(0, max);
  });
  if (payload.followerCount !== undefined) {
    const count = Number(payload.followerCount);
    fields.followerCount = Number.isFinite(count) && count > 0 ? Math.round(count) : 0;
  }
  if (payload.ageConfirmed !== undefined) fields.ageConfirmed = payload.ageConfirmed !== false;
  return fields;
}

function creatorCommissionRate(creator) {
  const value = Number(creator?.commissionRate);
  return Number.isFinite(value) && value >= 0 ? value : DEFAULT_COMMISSION_RATE;
}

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

async function checkCreatorAvailability({ email, phone: rawPhone }) {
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
    cleanEmail ? User.findOne({ email: cleanEmail }).select('_id').lean() : null,
    cleanPhone ? User.findOne({ $or: [{ phone: cleanPhone }, { phone: (rawPhone || '').trim() }] }).select('_id').lean() : null,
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
    // Say only that an account exists; never how it signs in.
    return { exists: false, existingCustomer: true };
  }

  return { exists: false };
}

async function generateUniqueCreatorCode(name) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const code = generateCreatorCode(name);
    const couponCode = `AY${code}`;
    const [creatorHit, couponOwner, couponHit] = await Promise.all([
      Creator.exists({ creatorCode: code }),
      Creator.exists({ couponCode }),
      Coupon.exists({ code: couponCode }),
    ]);
    if (!creatorHit && !couponOwner && !couponHit) return code;
  }
  const cleanName = (name || 'CREATOR').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6) || 'CREATOR';
  return `${cleanName}${Date.now().toString().slice(-6)}`;
}

async function notifyCreatorApplicationSubmitted(creator, { isResubmission = false } = {}) {
  const tasks = [];

  if (creator.email && !isPlaceholderEmail(creator.email)) {
    tasks.push(
      sendEmail({
        to: creator.email,
        subject: isResubmission
          ? 'Your AMA-YAAR Creator Application Was Updated'
          : 'We received your AMA-YAAR Creator Application',
        html: `
          <div style="font-family:sans-serif;max-width:520px;margin:auto;padding:20px;color:#111;">
            <h2 style="margin:0 0 12px;">${isResubmission ? 'Application Updated' : 'Application Received'}</h2>
            <p>Hi ${esc(creator.name)},</p>
            <p>${
              isResubmission
                ? 'We received your updated <strong>AMA-YAAR Creator Program</strong> application. Our partnerships team is reviewing your profile and will notify you within 24–48 hours.'
                : 'Thanks for applying to the <strong>AMA-YAAR Creator Program</strong>. Our partnerships team is reviewing your profile and will notify you within 24–48 hours.'
            }</p>
            <p style="font-size:13px;color:#555;">Platform: <strong>${esc(creator.primaryPlatform)}</strong> &bull; Handle: <strong>${esc(creator.instagram || creator.youtube || creator.otherSocial || 'N/A')}</strong></p>
            <a href="${env.publicClientUrl}/creator/login" style="display:inline-block;margin-top:12px;padding:10px 18px;background:#111;color:#fff;text-decoration:none;border-radius:6px;font-size:13px;">Check Application Status</a>
          </div>
        `,
        text: `Hi ${creator.name}, we received your AMA-YAAR Creator Application and will review it within 24-48 hours.`,
      }).then((res) => {
        if (res?.skipped) {
          console.warn(`[creator.service] Confirmation email skipped for ${creator.email}: ${res.error}`);
        }
        return res;
      })
    );
  }

  tasks.push(
    notifyAdmins({
      event: 'newUser',
      subject: `${isResubmission ? 'Updated' : 'New'} Creator Application: ${String(creator.name).replace(/[\r\n]/g, ' ')} (@${String(creator.instagram || creator.primaryPlatform).replace(/[\r\n]/g, ' ')})`,
      html: `
        <div style="font-family:sans-serif;padding:16px;">
          <h2>${isResubmission ? 'Updated Creator Application' : 'New Creator Application'}</h2>
          <p><strong>Name:</strong> ${esc(creator.name)}</p>
          <p><strong>Platform:</strong> ${esc(creator.primaryPlatform)} (${(creator.followerCount || 0).toLocaleString()} followers)</p>
          <p><strong>Email:</strong> ${esc(creator.email)} | <strong>Phone:</strong> ${esc(creator.phone)}</p>
          <p><strong>Handle:</strong> ${esc(creator.instagram || creator.youtube || 'N/A')}</p>
          <a href="${env.adminUrl || ''}/creators" style="display:inline-block;margin-top:10px;padding:8px 14px;background:#111;color:#fff;text-decoration:none;border-radius:6px;">Review in Admin</a>
        </div>
      `,
      text: `${isResubmission ? 'Updated' : 'New'} Creator application from ${creator.name} (${creator.email})`,
    })
  );

  await Promise.allSettled(tasks);
}

async function applyCreator({ userId, payload = {} }) {
  // Applicants must be signed in (the apply page verifies their email first).
  // Without this, anyone could attach an application, or a password, to someone else's account.
  if (!userId) {
    throw new ApiError(401, 'Please verify your email or sign in before applying.');
  }

  const user = await User.findById(userId).select('name email phone');
  if (!user) throw new ApiError(401, 'Your session has expired. Please sign in again.');

  const fields = pickApplicationFields(payload);
  const rawUserEmail = String(user.email || '').trim().toLowerCase();
  const rawPayloadEmail = String(payload.email || '').trim().toLowerCase();
  // Phone-authenticated accounts have a placeholder @guest/@mobile email; prefer the applicant's real email in that case.
  const email = !isPlaceholderEmail(rawUserEmail) ? rawUserEmail : rawPayloadEmail;
  const phone = normalizePhone(payload.phone || user.phone || '');
  fields.name = fields.name || user.name || '';

  if (!fields.name || !email || !phone) {
    throw new ApiError(400, 'Full name, email, and phone number are required.');
  }
  if (isPlaceholderEmail(email)) {
    throw new ApiError(400, 'Please provide a valid email address.');
  }

  const existing = await Creator.findOne({ user: user._id });
  if (existing) {
    if (existing.status === 'approved') {
      throw new ApiError(400, 'You are already an approved creator!');
    }
    if (existing.status === 'suspended') {
      throw new ApiError(403, 'Your creator account is suspended. Please contact support.');
    }
    // Only the applicant's own profile fields can change here.
    Object.assign(existing, fields, { email, phone, status: 'submitted', rejectionReason: '' });
    await existing.save();
    await notifyCreatorApplicationSubmitted(existing, { isResubmission: true });
    return existing;
  }

  const creatorCode = await generateUniqueCreatorCode(fields.name);
  const couponCode = `AY${creatorCode}`;

  let creator;
  try {
    creator = await Creator.create({
      ...fields,
      user: user._id,
      creatorCode,
      couponCode,
      email,
      phone,
      ageConfirmed: fields.ageConfirmed !== false,
      primaryPlatform: fields.primaryPlatform || 'Instagram',
      contentNiche: fields.contentNiche || 'Streetwear & Fashion',
      audienceLocation: fields.audienceLocation || 'India',
    });
  } catch (err) {
    if (err?.code === 11000) {
      throw new ApiError(409, 'Your application was already submitted. Please refresh the page.');
    }
    throw err;
  }

  // Notify Creator & Admins about application submission (awaited so serverless runtimes complete SMTP delivery)
  await notifyCreatorApplicationSubmitted(creator);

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

  // Count one click per visitor (IP + browser) per 30 minutes, so reloads and scripted hits don't inflate clicks.
  const recent = ip
    ? await CreatorClick.exists({
      creator: creator._id,
      ip,
      userAgent: String(userAgent || '').slice(0, 300),
      createdAt: { $gte: new Date(Date.now() - CLICK_DEDUPE_MS) },
    })
    : null;

  if (!recent) {
    await CreatorClick.create({
      creator: creator._id,
      creatorCode: creator.creatorCode,
      ip,
      userAgent: String(userAgent || '').slice(0, 300),
      sourceUrl: String(sourceUrl || '').slice(0, 500),
      targetUrl: String(targetUrl || '').slice(0, 500),
    });

    await Creator.updateOne({ _id: creator._id }, { $inc: { 'metrics.clicks': 1 } });
  }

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

  // Use the click ledger as a fallback so stale creator counters do not hide conversions.
  const trackedClicks = await CreatorClick.countDocuments({ creator: current._id });
  const clickCount = Math.max(Number(current.metrics?.clicks) || 0, trackedClicks);

  // Coupon-attributed orders stay separate because coupon redemption does not identify a link click.
  const linkOrders = await CommissionTransaction.countDocuments({
    creator: current._id,
    attributionType: 'link',
    status: { $ne: 'reversed' },
  });
  const conversionRate = clickCount > 0
    ? Math.min(100, (linkOrders / clickCount) * 100).toFixed(1)
    : null;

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
      clicks: clickCount,
      orders: current.metrics.orders || 0,
      sales: current.metrics.sales || 0,
      commissionsEarned: current.metrics.commissionsEarned || 0,
      conversionRate: conversionRate === null ? null : `${conversionRate}%`,
      linkOrders,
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

function sanitizeBankDetails(input = {}) {
  const clean = (value) => String(value ?? '').trim();
  const details = {
    accountHolderName: clean(input.accountHolderName).slice(0, 100),
    accountNumber: clean(input.accountNumber).replace(/[\s-]/g, ''),
    ifscCode: clean(input.ifscCode).toUpperCase(),
    bankName: clean(input.bankName).slice(0, 100),
    upiId: clean(input.upiId).toLowerCase(),
  };

  if (!details.accountNumber && !details.upiId) {
    throw new ApiError(400, 'Add a UPI ID or a bank account.');
  }
  if (details.upiId && !/^[a-z0-9._-]{2,256}@[a-z][a-z0-9]{1,63}$/.test(details.upiId)) {
    throw new ApiError(400, 'Enter a valid UPI ID, for example name@okhdfcbank.');
  }
  if (details.accountNumber) {
    if (!/^\d{9,18}$/.test(details.accountNumber)) {
      throw new ApiError(400, 'Account number must be 9 to 18 digits.');
    }
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(details.ifscCode)) {
      throw new ApiError(400, 'Enter a valid IFSC code, for example HDFC0001234.');
    }
    if (!details.accountHolderName) {
      throw new ApiError(400, 'Enter the account holder name.');
    }
  }
  return details;
}

async function updateBankDetails(userId, bankDetails) {
  const creator = await Creator.findOneAndUpdate(
    { user: userId },
    { $set: { bankDetails: sanitizeBankDetails(bankDetails || {}) } },
    { new: true }
  );
  if (!creator) throw new ApiError(404, 'Creator not found');
  return creator;
}

async function requestPayout(userId, amount) {
  const creator = await Creator.findOne({ user: userId });
  if (!creator) throw new ApiError(404, 'Creator not found');
  if (creator.status !== 'approved') throw new ApiError(403, 'Creator is not approved');

  const requestedAmount = Math.round(Number(amount) * 100) / 100;
  const minimumPayout = creatorMinPayout(creator);
  if (!Number.isFinite(requestedAmount) || requestedAmount < minimumPayout) {
    throw new ApiError(400, `Minimum payout request amount is ₹${minimumPayout}`);
  }

  await releaseDueCommissions(creator._id);
  const payable = await Creator.findById(creator._id);
  if (!payable) throw new ApiError(404, 'Creator not found');

  if (!payable.bankDetails?.accountNumber && !payable.bankDetails?.upiId) {
    throw new ApiError(400, 'Please provide your bank account or UPI details before requesting a payout.');
  }

  // Take the money in one atomic step, so two requests at once cannot both spend the same balance.
  const debited = await Creator.findOneAndUpdate(
    { _id: payable._id, status: 'approved', 'wallet.available': { $gte: requestedAmount } },
    { $inc: { 'wallet.available': -requestedAmount } },
    { new: true }
  );
  if (!debited) {
    const fresh = await Creator.findById(payable._id).select('wallet').lean();
    const available = Number(fresh?.wallet?.available) || 0;
    throw new ApiError(400, `Insufficient available balance. You have ₹${available} available. Commission stays unpaid until the order is delivered and the return window has ended.`);
  }

  let payout;
  try {
    payout = await CreatorPayout.create({
      creator: payable._id,
      amount: requestedAmount,
      bankDetails: payable.bankDetails,
      status: 'requested',
    });
  } catch (err) {
    // Give the money back if the request could not be recorded.
    await Creator.updateOne({ _id: payable._id }, { $inc: { 'wallet.available': requestedAmount } });
    throw err;
  }

  const emailTasks = [];
  if (creator.email) {
    emailTasks.push(
      sendEmail({
        to: creator.email,
        subject: `Payout Request Received: ₹${requestedAmount}`,
        html: `
          <div style="font-family:sans-serif;max-width:520px;margin:auto;padding:20px;color:#111;">
            <h2 style="margin:0 0 12px;">Payout Request Received</h2>
            <p>Hi ${esc(creator.name)},</p>
            <p>We received your payout request for <strong>₹${requestedAmount}</strong>. Our finance team will process it shortly to your saved bank/UPI details.</p>
          </div>
        `,
        text: `Hi ${creator.name}, we received your payout request for ₹${requestedAmount}.`,
      })
    );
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

  emailTasks.push(
    notifyAdmins({
      event: 'newUser',
      subject: `Creator Payout Request: ₹${requestedAmount} by ${creator.name}`,
      html: `
        <div style="font-family:sans-serif;padding:16px;">
          <h3>Creator Payout Request</h3>
          <p><strong>Creator:</strong> ${esc(creator.name)} (${esc(creator.creatorCode)})</p>
          <p><strong>Amount:</strong> ₹${requestedAmount}</p>
          <p><strong>UPI / Bank:</strong> ${esc(payable.bankDetails.upiId || payable.bankDetails.accountNumber)}</p>
        </div>
      `,
      text: `Creator ${creator.name} requested payout of ₹${requestedAmount}`,
    })
  );

  await Promise.allSettled(emailTasks);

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
  const sortOrder = status === 'coupon_requested'
    ? { couponRequestedAt: -1, createdAt: -1 }
    : { createdAt: -1 };
  const creators = await Creator.find(filter)
    .populate('user', 'name email phone avatar')
    .populate('featuredProducts', 'name slug price images')
    .sort(sortOrder)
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
    isActive: coupon ? coupon.isActive !== false : false,
    code: creator?.couponCode || '',
    requestStatus: creator?.couponRequestStatus || 'none',
    requestReason: creator?.couponRequestReason || '',
    requestedUses: creator?.couponRequestedUses || null,
    requestedExtraUses: creator?.couponRequestedExtraUses || null,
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

async function requestCouponRenewal(userId, { extraUses, requestedUses, reason } = {}) {
  const creator = await Creator.findOne({ user: userId });
  if (!creator) throw new ApiError(404, 'Creator profile not found.');
  if (creator.status !== 'approved') {
    throw new ApiError(400, 'Only approved creators can request a coupon.');
  }
  if (creator.couponRequestStatus === 'pending') {
    throw new ApiError(400, 'Your coupon request is already pending with admin.');
  }

  const current = await getCreatorCouponStatus(creator);
  const currentLimit = current.usageLimit || creatorCouponUses(creator);
  const isIncrease = current.state === 'active';
  let targetUses;
  let storedExtraUses = null;

  if (isIncrease) {
    if (extraUses !== undefined && extraUses !== null && String(extraUses).trim() !== '') {
      storedExtraUses = parseUses(extraUses);
      targetUses = currentLimit + storedExtraUses;
    } else if (requestedUses !== undefined && requestedUses !== null && String(requestedUses).trim() !== '') {
      targetUses = parseUses(requestedUses);
      if (current.usageLimit > 0 && targetUses <= current.usageLimit) {
        throw new ApiError(400, `Requested uses must be greater than your current limit (${current.usageLimit}).`);
      }
      storedExtraUses = targetUses - currentLimit;
    } else {
      storedExtraUses = 5;
      targetUses = currentLimit + storedExtraUses;
    }
  } else {
    const rawNewUses = extraUses !== undefined && extraUses !== null && String(extraUses).trim() !== ''
      ? extraUses
      : requestedUses;
    targetUses = rawNewUses !== undefined && rawNewUses !== null && String(rawNewUses).trim() !== ''
      ? parseUses(rawNewUses)
      : currentLimit;
  }

  const cleanReason = typeof reason === 'string' ? reason.trim().slice(0, 240) : '';
  const defaultReason = isIncrease
    ? `Add +${storedExtraUses} extra uses (${currentLimit} → ${targetUses} total)`
    : current.label;

  creator.couponRequestStatus = 'pending';
  creator.couponRequestedUses = targetUses;
  creator.couponRequestedExtraUses = storedExtraUses;
  creator.couponRequestReason = cleanReason || defaultReason;
  creator.couponRequestedAt = new Date();
  await creator.save();

  const pendingCouponRequests = await Creator.countDocuments({ couponRequestStatus: 'pending' });
  try {
    emitAdminEvent('coupon_requested', {
      creatorId: creator._id,
      name: creator.name,
      creatorCode: creator.creatorCode,
      couponCode: creator.couponCode,
      requestedUses: targetUses,
      requestedExtraUses: storedExtraUses,
      reason: creator.couponRequestReason,
      pendingCount: pendingCouponRequests,
    });
  } catch (_) {}

  const summaryText = isIncrease
    ? `requested +${storedExtraUses} extra coupon uses (from ${currentLimit} to ${targetUses} total)`
    : `asked for a new coupon because their code is ${current.label} (requested ${targetUses} uses)`;
  const emailTasks = [
    notifyAdmins({
      event: 'couponRequest',
      subject: isIncrease
        ? `Creator coupon uses increase request: ${creator.name}`
        : `Creator coupon request: ${creator.name}`,
      html: `
        <div style="font-family:sans-serif;padding:16px;">
          <h2>${isIncrease ? 'Creator coupon uses increase request' : 'Creator coupon request'}</h2>
          <p><strong>${esc(creator.name)}</strong> ${esc(summaryText)}.</p>
          <p><strong>Email:</strong> ${esc(creator.email)}</p>
          <p><strong>Code:</strong> ${esc(creator.couponCode || 'Not set')}</p>
          ${cleanReason ? `<p><strong>Note:</strong> ${esc(cleanReason)}</p>` : ''}
          <p>The request is pending in the admin creators list.</p>
          <a href="${env.adminUrl || ''}/creators" style="display:inline-block;margin-top:10px;padding:8px 14px;background:#111;color:#fff;text-decoration:none;border-radius:6px;">Review in Admin</a>
        </div>
      `,
      text: `${creator.name} (${creator.email}) ${summaryText}.`,
    }),
  ];

  if (creator.email) {
    emailTasks.push(
      sendEmail({
        to: creator.email,
        subject: 'We received your AMA-YAAR coupon request',
        html: `
          <div style="font-family:sans-serif;max-width:520px;margin:auto;padding:20px;color:#111;">
            <p>Hi ${esc(creator.name)},</p>
            <p>We received your request ${isIncrease ? `to add <strong>+${storedExtraUses}</strong> extra uses on <strong>${esc(creator.couponCode)}</strong> (new total: <strong>${targetUses}</strong>)` : `for a new audience coupon (${targetUses} uses) because your current code is <strong>${esc(current.label)}</strong>`}. It is pending with our team.</p>
          </div>
        `,
        text: `Hi ${creator.name}, we received your coupon request (${isIncrease ? `+${storedExtraUses} extra uses, ${targetUses} total` : `${targetUses} uses`}). It is pending with our team.`,
      })
    );
  }

  await Promise.allSettled(emailTasks);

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
    creator: creator._id,
  });
}

// Turn off a creator's audience coupon (on rejection or suspension).
async function deactivateCreatorCoupon(creator) {
  if (!creator?.couponCode) return;
  await Coupon.updateOne({ code: creator.couponCode }, { $set: { isActive: false } });
}

// A coupon with this code that was not made for this creator (for example a store coupon).
function couponBelongsToOther(coupon, creator) {
  if (coupon.creator) return !sameId(coupon.creator, creator._id);
  // Older coupons have no owner: one made before the creator existed is not theirs.
  return Boolean(coupon.createdAt && creator.createdAt && new Date(coupon.createdAt) < new Date(creator.createdAt));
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
  creator.couponRequestedUses = null;
  creator.couponRequestedExtraUses = null;
  await creator.save();
  return coupon;
}

async function fulfillCouponRequestAdmin(id, { couponUsageLimit, customerDiscountRate, mode } = {}) {
  const creator = await Creator.findById(id);
  if (!creator) throw new ApiError(404, 'Creator not found');
  if (creator.status !== 'approved') {
    throw new ApiError(400, 'Approve this creator before issuing a coupon.');
  }

  if (couponUsageLimit !== undefined) {
    creator.couponUsageLimit = parseUses(couponUsageLimit);
  } else if (creator.couponRequestedUses) {
    creator.couponUsageLimit = parseUses(creator.couponRequestedUses);
  }
  if (customerDiscountRate !== undefined) {
    creator.customerDiscountRate = parsePercent(customerDiscountRate, 'Customer discount');
  }

  const current = await getCreatorCouponStatus(creator);
  const shouldIncreaseExisting = mode === 'increase' || (mode !== 'reissue' && current.state === 'active' && Boolean(creator.couponCode));
  const uses = creatorCouponUses(creator);

  let coupon;
  if (shouldIncreaseExisting) {
    await syncCreatorCoupon(creator, { updateUses: true });
    creator.couponRequestStatus = 'none';
    creator.couponRequestReason = '';
    creator.couponRequestedUses = null;
    creator.couponRequestedExtraUses = null;
    await creator.save();
    coupon = await Coupon.findOne({ code: creator.couponCode }).lean();

    if (creator.email) {
      await sendEmail({
        to: creator.email,
        subject: 'Your AMA-YAAR coupon uses were increased',
        html: `
          <div style="font-family:sans-serif;max-width:520px;margin:auto;padding:20px;color:#111;">
            <p>Hi ${esc(creator.name)},</p>
            <p>Your request is approved. Your audience code <strong>${esc(creator.couponCode)}</strong> now supports up to <strong>${uses}</strong> total uses (${creatorDiscount(creator)}% off).</p>
          </div>
        `,
        text: `Hi ${creator.name}, your code ${creator.couponCode} now supports up to ${uses} total uses.`,
      }).catch(() => {});
    }
  } else {
    coupon = (await issueNewCreatorCoupon(creator)).toObject();

    if (creator.email) {
      await sendEmail({
        to: creator.email,
        subject: 'Your new AMA-YAAR creator coupon is ready',
        html: `
          <div style="font-family:sans-serif;max-width:520px;margin:auto;padding:20px;color:#111;">
            <p>Hi ${esc(creator.name)},</p>
            <p>Your coupon request is approved. Your new audience code is <strong>${creator.couponCode}</strong>.</p>
            <p>It gives <strong>${creatorDiscount(creator)}% off</strong> and can be used <strong>${uses}</strong> time${uses === 1 ? '' : 's'}.</p>
          </div>
        `,
        text: `Hi ${creator.name}, your new coupon is ${creator.couponCode}. It gives ${creatorDiscount(creator)}% off and can be used ${uses} times.`,
      }).catch(() => {});
    }
  }

  const [pendingCouponRequests, pendingPayoutRequests] = await Promise.all([
    Creator.countDocuments({ couponRequestStatus: 'pending' }),
    countOpenPayoutRequests(),
  ]);
  try {
    emitAdminEvent('creator_counts_updated', { pendingCouponRequests, pendingPayoutRequests });
  } catch (_) {}

  return {
    _id: creator._id,
    mode: shouldIncreaseExisting ? 'increase' : 'reissue',
    couponCode: creator.couponCode,
    couponUsageLimit: uses,
    customerDiscountRate: creator.customerDiscountRate,
    couponRequestStatus: 'none',
    couponRequestReason: '',
    couponRequestedUses: null,
    couponRequestedExtraUses: null,
    pendingCouponRequests,
    pendingPayoutRequests,
    couponStatus: buildCouponStatus(creator, coupon),
  };
}

async function rejectCouponRequestAdmin(id, { reason } = {}) {
  const creator = await Creator.findById(id);
  if (!creator) throw new ApiError(404, 'Creator not found');
  if (creator.couponRequestStatus !== 'pending') {
    throw new ApiError(400, 'No pending coupon request for this creator.');
  }

  const cleanReason = typeof reason === 'string' ? reason.trim().slice(0, 240) : '';
  creator.couponRequestStatus = 'none';
  creator.couponRequestReason = '';
  creator.couponRequestedUses = null;
  creator.couponRequestedExtraUses = null;
  creator.couponRequestedAt = null;
  await creator.save();

  if (creator.email && !isPlaceholderEmail(creator.email)) {
    await sendEmail({
      to: creator.email,
      subject: 'Update on your AMA-YAAR coupon request',
      html: `
        <div style="font-family:sans-serif;max-width:520px;margin:auto;padding:20px;color:#111;">
          <p>Hi ${esc(creator.name)},</p>
          <p>Your recent request for additional coupon uses could not be approved at this time${cleanReason ? ` (${esc(cleanReason)})` : ''}.</p>
          <p>Your creator account and dashboard remain active.</p>
        </div>
      `,
      text: `Hi ${creator.name}, your recent coupon request was declined${cleanReason ? ` (${cleanReason})` : ''}. Your creator account and dashboard remain active.`,
    }).catch(() => {});
  }

  const [pendingCouponRequests, pendingPayoutRequests, couponStatus] = await Promise.all([
    Creator.countDocuments({ couponRequestStatus: 'pending' }),
    countOpenPayoutRequests(),
    getCreatorCouponStatus(creator),
  ]);
  try {
    emitAdminEvent('creator_counts_updated', { pendingCouponRequests, pendingPayoutRequests });
  } catch (_) {}

  return {
    _id: creator._id,
    couponRequestStatus: 'none',
    couponRequestReason: '',
    couponRequestedUses: null,
    couponRequestedExtraUses: null,
    pendingCouponRequests,
    pendingPayoutRequests,
    couponStatus,
  };
}

async function toggleCreatorCouponStatusAdmin(id, { isActive } = {}) {
  if (typeof isActive !== 'boolean') {
    throw new ApiError(400, 'isActive must be a boolean');
  }

  const creator = await Creator.findById(id);
  if (!creator) throw new ApiError(404, 'Creator not found');

  if (isActive && creator.status !== 'approved') {
    throw new ApiError(400, 'Approve this creator before activating their coupon.');
  }

  if (!creator.couponCode) {
    if (!isActive) {
      throw new ApiError(400, 'This creator does not have a coupon code yet.');
    }
    await syncCreatorCoupon(creator);
    await creator.save();
  } else if (isActive) {
    const existingCoupon = await Coupon.findOne({ code: creator.couponCode });
    if (!existingCoupon || couponBelongsToOther(existingCoupon, creator)) {
      await syncCreatorCoupon(creator);
      await creator.save();
    } else {
      if (
        Number(existingCoupon.usageLimit) > 0
        && Number(existingCoupon.usedCount || 0) >= Number(existingCoupon.usageLimit)
      ) {
        throw new ApiError(400, 'Coupon usage limit is reached. Increase uses or issue a new coupon first.');
      }
      const { now, expiry } = couponWindow();
      existingCoupon.isActive = true;
      if (!existingCoupon.startDate || existingCoupon.startDate > now) existingCoupon.startDate = now;
      if (!existingCoupon.expiryDate || existingCoupon.expiryDate < now) existingCoupon.expiryDate = expiry;
      await existingCoupon.save();
    }
  } else {
    await deactivateCreatorCoupon(creator);
  }

  const couponStatus = await getCreatorCouponStatus(creator);
  return {
    _id: creator._id,
    couponCode: creator.couponCode,
    isActive: couponStatus.state === 'active',
    couponStatus,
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

  let existingCoupon = await Coupon.findOne({ code: creator.couponCode });

  if (existingCoupon && couponBelongsToOther(existingCoupon, creator)) {
    // Never take over a coupon that someone else owns: give the creator a fresh code instead.
    creator.couponCode = await generateFreshCouponCode(creator);
    existingCoupon = null;
  }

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
  if (!existingCoupon.creator) existingCoupon.creator = creator._id;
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

  if (creator.status === 'approved') {
    await syncCreatorCoupon(creator, { updateUses: couponUsageLimit !== undefined });
    if (couponUsageLimit !== undefined && creator.couponRequestStatus === 'pending') {
      creator.couponRequestStatus = 'none';
      creator.couponRequestReason = '';
      creator.couponRequestedUses = null;
      creator.couponRequestedExtraUses = null;
    }
  }

  await creator.save();

  if (couponUsageLimit !== undefined) {
    try {
      const [pendingCouponRequests, pendingPayoutRequests] = await Promise.all([
        Creator.countDocuments({ couponRequestStatus: 'pending' }),
        countOpenPayoutRequests(),
      ]);
      emitAdminEvent('creator_counts_updated', { pendingCouponRequests, pendingPayoutRequests });
    } catch (_) {}
  }

  return creator;
}

async function updateCreatorStatusAdmin(id, { status, rejectionReason, commissionRate, customerDiscountRate, couponUsageLimit }) {
  if (status !== undefined && !ADMIN_STATUSES.includes(status)) {
    throw new ApiError(400, `Status must be one of: ${ADMIN_STATUSES.join(', ')}`);
  }

  const creator = await Creator.findById(id);
  if (!creator) throw new ApiError(404, 'Creator not found');

  const previousStatus = creator.status;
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
  } else if (status === 'rejected' || status === 'suspended') {
    // Shoppers should not keep getting a discount from a creator who is not active.
    await deactivateCreatorCoupon(creator);
  }

  await creator.save();

  const statusChanged = Boolean(status) && status !== previousStatus;

  // Notify Creator & Admin on status change
  const clientBase = (env.publicClientUrl || 'https://www.amayaar.in').replace(/\/+$/, '');
  const emailTasks = [];

  let recipientEmail = creator.email;
  if (isPlaceholderEmail(recipientEmail) && creator.user) {
    const linkedUser = await User.findById(creator.user).select('email').lean();
    if (linkedUser?.email && !isPlaceholderEmail(linkedUser.email)) {
      recipientEmail = linkedUser.email.trim().toLowerCase();
      creator.email = recipientEmail;
      await creator.save();
    }
  }

  if (recipientEmail && !isPlaceholderEmail(recipientEmail) && statusChanged) {
    let subject = `AMA-YAAR Creator Application Update: ${status}`;
    let bodyHtml = `<p>Hi ${esc(creator.name)}, your creator application status is now <strong>${esc(status)}</strong>.</p>`;
    const referralLink = `${clientBase}/?ref=${encodeURIComponent(creator.creatorCode)}`;

    if (status === 'approved') {
      subject = "You're Approved! Welcome to AMA-YAAR Creator Studio";
      bodyHtml = `
        <h2 style="margin:0 0 12px;">Welcome to AMA-YAAR Creators!</h2>
        <p>Hi ${esc(creator.name)},</p>
        <p>Your creator application has been <strong>approved</strong>. Your tracking link and audience discount code are now active:</p>
        <ul style="font-size:13px;line-height:1.7;">
          <li><strong>Referral Link:</strong> <a href="${referralLink}">${referralLink}</a></li>
          <li><strong>Discount Code:</strong> ${esc(creator.couponCode)} (${creatorDiscount(creator)}% off, ${creatorCouponUses(creator)} uses)</li>
          <li><strong>Commission Rate:</strong> ${creatorCommissionRate(creator)}% on eligible sales</li>
        </ul>
        <a href="${clientBase}/creator/login" style="display:inline-block;margin-top:12px;padding:10px 18px;background:#111;color:#fff;text-decoration:none;border-radius:6px;font-size:13px;">Open Creator Studio</a>
      `;
    } else if (status === 'under_review') {
      subject = 'Your AMA-YAAR Creator Application is Under Review';
      bodyHtml = `
        <h2 style="margin:0 0 12px;">Application Under Review</h2>
        <p>Hi ${esc(creator.name)},</p>
        <p>Our partnerships team is currently reviewing your creator profile. We will email you once a decision is made.</p>
      `;
    } else if (status === 'rejected') {
      subject = 'Update on Your AMA-YAAR Creator Application';
      bodyHtml = `
        <h2 style="margin:0 0 12px;">Application Not Approved</h2>
        <p>Hi ${esc(creator.name)},</p>
        <p>${esc(creator.rejectionReason || 'Unfortunately, your creator application was not approved at this time. You can update your profile and reapply anytime.')}</p>
        <a href="${clientBase}/pages/creator-application" style="display:inline-block;margin-top:12px;padding:10px 18px;background:#111;color:#fff;text-decoration:none;border-radius:6px;font-size:13px;">Update &amp; Reapply</a>
      `;
    } else if (status === 'suspended') {
      subject = 'Your AMA-YAAR Creator Account is Suspended';
      bodyHtml = `
        <h2 style="margin:0 0 12px;">Creator Access Suspended</h2>
        <p>Hi ${esc(creator.name)},</p>
        <p>${esc(creator.rejectionReason || 'Your creator account has been suspended. Please contact our support team for details.')}</p>
      `;
    }

    emailTasks.push(
      sendEmail({
        to: recipientEmail,
        subject,
        html: `<div style="font-family:sans-serif;max-width:520px;margin:auto;padding:20px;color:#111;">${bodyHtml}</div>`,
        text: status === 'approved'
          ? `Hi ${creator.name}, your AMA-YAAR Creator application is approved! Referral Link: ${referralLink} | Discount Code: ${creator.couponCode}`
          : `Hi ${creator.name}, your AMA-YAAR Creator status is now: ${status}.`,
      }).then((res) => {
        if (res?.skipped) {
          console.warn(`[creator.service] Status email skipped for ${recipientEmail}: ${res.error}`);
        }
        return res;
      })
    );
  }

  if (statusChanged) {
    emailTasks.push(
      notifyAdmins({
        event: 'newUser',
        subject: `Creator Status Updated: ${creator.name} (${status})`,
        html: `<div style="font-family:sans-serif;padding:16px;"><p>Creator <strong>${esc(creator.name)}</strong> (${esc(creator.email)}) status changed to <strong>${status}</strong>.</p></div>`,
        text: `Creator ${creator.name} status changed to ${status}`,
      })
    );
  }

  if (emailTasks.length) {
    await Promise.allSettled(emailTasks);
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
  const [pendingPayoutRequests, pendingCouponRequests] = await Promise.all([
    countOpenPayoutRequests(),
    Creator.countDocuments({ couponRequestStatus: 'pending' }),
  ]);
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
    pendingCouponRequests,
    latestPayoutRequest,
    pagination: {
      total,
      page: Number(page),
      limit: Number(limit),
      pages: Math.ceil(total / Number(limit)) || 1,
    },
  };
}

// Which statuses a payout may move to from each open status. paid, rejected and failed are final.
const PAYOUT_TRANSITIONS = {
  requested: ['under_review', 'approved', 'processing', 'paid', 'rejected', 'failed'],
  under_review: ['approved', 'processing', 'paid', 'rejected', 'failed'],
  approved: ['processing', 'paid', 'rejected', 'failed'],
  processing: ['paid', 'rejected', 'failed'],
};

async function processPayoutAdmin(payoutId, { status, paymentReference, adminNotes } = {}) {
  const allStatuses = CreatorPayout.schema.path('status').enumValues;
  if (!status || !allStatuses.includes(status) || status === 'requested') {
    throw new ApiError(400, 'Choose a valid payout status.');
  }

  const payout = await CreatorPayout.findById(payoutId);
  if (!payout) throw new ApiError(404, 'Payout not found');

  const allowed = PAYOUT_TRANSITIONS[payout.status] || [];
  if (!allowed.includes(status)) {
    throw new ApiError(400, `This payout is already ${payout.status} and cannot be changed to ${status}.`);
  }

  const reference = String(paymentReference || '').trim();
  if (status === 'paid' && !reference) {
    throw new ApiError(400, 'Enter the bank UTR or transaction reference to mark this payout as paid.');
  }

  const set = { status };
  if (reference) set.paymentReference = reference;
  if (adminNotes) set.adminNotes = String(adminNotes).trim();
  if (['paid', 'rejected', 'failed'].includes(status)) set.processedAt = new Date();

  // Move the payout only if nobody changed it in the meantime, so money moves exactly once.
  const updated = await CreatorPayout.findOneAndUpdate(
    { _id: payout._id, status: payout.status },
    { $set: set },
    { new: true }
  );
  if (!updated) {
    throw new ApiError(409, 'This payout was just updated by someone else. Refresh and try again.');
  }

  if (status === 'paid') {
    await Creator.updateOne({ _id: payout.creator }, { $inc: { 'wallet.paid': payout.amount } });
  } else if (status === 'rejected' || status === 'failed') {
    // Return the money to the creator's available balance.
    await Creator.updateOne({ _id: payout.creator }, { $inc: { 'wallet.available': payout.amount } });
  }

  const creator = await Creator.findById(payout.creator).select('name email').lean();
  if (!creator) return updated;
  paymentReference = reference;

  const emailTasks = [];
  if (creator.email) {
    const isPaid = status === 'paid';
    emailTasks.push(
      sendEmail({
        to: creator.email,
        subject: isPaid
          ? `Payout Sent: ₹${payout.amount} from AMA-YAAR`
          : `Payout Update (${status}): ₹${payout.amount}`,
        html: `
          <div style="font-family:sans-serif;max-width:520px;margin:auto;padding:20px;color:#111;">
            <h2 style="margin:0 0 12px;">${isPaid ? 'Payout Processed' : 'Payout Status Update'}</h2>
            <p>Hi ${esc(creator.name)},</p>
            <p>${
              isPaid
                ? `Your payout of <strong>₹${payout.amount}</strong> has been marked as paid.${paymentReference ? ` Reference: <strong>${esc(paymentReference)}</strong>.` : ''}`
                : `Your payout request of <strong>₹${payout.amount}</strong> was marked as <strong>${status}</strong>.${['rejected', 'failed'].includes(status) ? ' The amount was returned to your available wallet balance.' : ''}`
            }</p>
            ${adminNotes ? `<p style="font-size:13px;color:#555;">Note: ${esc(adminNotes)}</p>` : ''}
          </div>
        `,
        text: `Hi ${creator.name}, your payout of ₹${payout.amount} is now ${status}.`,
      })
    );
  }

  emailTasks.push(
    notifyAdmins({
      event: 'newUser',
      subject: `Creator Payout ${status}: ₹${payout.amount} (${creator.name})`,
      html: `<div style="font-family:sans-serif;padding:16px;"><p>Payout of <strong>₹${payout.amount}</strong> for <strong>${esc(creator.name)}</strong> was marked as <strong>${status}</strong>.</p></div>`,
      text: `Creator payout ₹${payout.amount} for ${creator.name} marked as ${status}.`,
    })
  );

  await Promise.allSettled(emailTasks);

  try {
    const [pendingCouponRequests, pendingPayoutRequests] = await Promise.all([
      Creator.countDocuments({ couponRequestStatus: 'pending' }),
      countOpenPayoutRequests(),
    ]);
    emitAdminEvent('creator_counts_updated', { pendingCouponRequests, pendingPayoutRequests });
  } catch (_) {}

  return updated;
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

const OPEN_TX_STATUSES = ['pending', 'approved', 'available'];

function walletPath(status) {
  if (status === 'available') return 'wallet.available';
  if (status === 'approved') return 'wallet.approved';
  return 'wallet.pending';
}

function addInc(inc, path, amount) {
  if (!amount) return;
  inc[path] = (inc[path] || 0) + amount;
}

// Wallet and metric changes are applied with $inc, so parallel updates never overwrite each other.
async function incCreator(creatorId, inc) {
  const clean = Object.fromEntries(Object.entries(inc).filter(([, value]) => value));
  if (!Object.keys(clean).length) return;
  await Creator.updateOne({ _id: creatorId }, { $inc: clean });
}

function hasOpenReturn(orderId) {
  return ReturnRequest.exists({ order: orderId, status: { $in: OPEN_RETURN_STATUSES } });
}

const ORDER_FIELDS_FOR_SYNC = 'status statusHistory items updatedAt createdAt';

async function syncCommissionTransaction(transaction, preloadedOrder) {
  if (!transaction || !OPEN_TX_STATUSES.includes(transaction.status)) return transaction;

  const order = preloadedOrder
    || await Order.findById(transaction.order).select(ORDER_FIELDS_FOR_SYNC).lean();
  if (!order) return transaction;

  if (CLOSED_ORDER_STATUSES.includes(order.status)) {
    return reverseOrderCommission(order._id, `Order ${order.status}`);
  }

  const deliveredAt = order.status === 'delivered' ? deliveredAtOf(order) : null;
  let availableAt = null;
  let shouldEarn = false;
  if (deliveredAt) {
    const days = await returnWindowDays(order);
    availableAt = new Date(deliveredAt.getTime() + days * DAY_MS);
    // A return still being handled keeps the commission on hold, even after the window.
    shouldEarn = Date.now() >= availableAt.getTime() && !(await hasOpenReturn(order._id));
  }

  let target = 'pending';
  if (shouldEarn) target = 'available';
  // Once released for a delivered order it stays released; a later return is taken back on reversal.
  else if (transaction.status === 'available' && order.status === 'delivered') target = 'available';

  const sameTime = (transaction.availableAt ? new Date(transaction.availableAt).getTime() : null)
    === (availableAt ? availableAt.getTime() : null);

  if (target === transaction.status) {
    if (!sameTime) {
      await CommissionTransaction.updateOne({ _id: transaction._id }, { $set: { availableAt } });
      transaction.availableAt = availableAt;
    }
    return transaction;
  }

  // Move the transaction only if it is still where we read it, so its money moves once.
  const updated = await CommissionTransaction.findOneAndUpdate(
    { _id: transaction._id, status: transaction.status },
    { $set: { status: target, availableAt, earned: target === 'available' } },
    { new: true }
  );
  if (!updated) return CommissionTransaction.findById(transaction._id);

  const amount = Number(transaction.commissionAmount) || 0;
  const inc = {};
  addInc(inc, walletPath(transaction.status), -amount);
  addInc(inc, walletPath(target), amount);
  const wasCounted = transaction.earned !== false;
  const nowCounted = target === 'available';
  if (wasCounted && !nowCounted) addInc(inc, 'metrics.commissionsEarned', -amount);
  if (!wasCounted && nowCounted) addInc(inc, 'metrics.commissionsEarned', amount);
  await incCreator(transaction.creator, inc);

  return updated;
}

async function releaseDueCommissions(creatorId) {
  const filter = { status: { $in: OPEN_TX_STATUSES } };
  if (creatorId) filter.creator = creatorId;
  const transactions = await CommissionTransaction.find(filter);
  if (!transactions.length) return;

  const orders = await Order.find({ _id: { $in: transactions.map((tx) => tx.order) } })
    .select(ORDER_FIELDS_FOR_SYNC)
    .lean();
  const ordersById = new Map(orders.map((order) => [String(order._id), order]));

  for (const transaction of transactions) {
    try {
      await syncCommissionTransaction(transaction, ordersById.get(String(transaction.order)));
    } catch (err) {
      console.error('[releaseDueCommissions] Error:', err.message);
    }
  }
}

// The goods value commission is paid on: after the coupon, and (by default) without GST.
// Admin setting creatorCommissionBase = 'incl_gst' pays on the value including GST instead.
async function commissionBaseFor(order) {
  const net = Math.max(0, (Number(order?.subtotal) || 0) - (Number(order?.couponDiscount) || 0));
  let settings = null;
  try {
    settings = await settingService.getDeliverySettings();
  } catch (_) {}
  if (settings?.creatorCommissionBase === 'incl_gst') {
    // Goods value as the customer paid it, GST included.
    if (order?.gstInclusive) return net;
    return Math.round(net + (Number(order?.goodsTax ?? order?.tax) || 0));
  }
  if (Number.isFinite(Number(order?.goodsValueExGst)) && order?.goodsValueExGst !== null && order?.goodsValueExGst !== undefined) {
    return Math.round(Number(order.goodsValueExGst));
  }
  // Older orders: prices that included GST have it taken out.
  if (order?.gstInclusive) return Math.max(0, Math.round(net - (Number(order.goodsTax ?? order.tax) || 0)));
  return Math.round(net);
}

function linesFromOrder(order, commissionAmount, eligibleValue) {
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
  const net = eligibleValue !== undefined
    ? Math.max(0, Number(eligibleValue) || 0)
    : Math.max(0, Number(order?.subtotal || grossTotal) - Number(order?.couponDiscount || 0));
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

async function findApprovedCreator(query) {
  return Creator.findOne({ ...query, status: 'approved' });
}

async function attributeOrderCommission({ order, creatorCode, couponCode }) {
  try {
    if (!order || CLOSED_ORDER_STATUSES.includes(order.status)) return null;

    // Online orders count only once the payment is verified; abandoned payments earn nothing.
    const provider = String(order.paymentInfo?.provider || '').toLowerCase();
    if (provider !== 'cod' && order.paymentInfo?.status !== 'paid') return null;

    // Prevent duplicate commission attribution for the same order
    const existingTx = await CommissionTransaction.findOne({ order: order._id });
    if (existingTx) return existingTx;

    let creator = null;
    let attributionType = 'coupon';
    let source = couponCode;

    const couponCreator = couponCode
      ? await findApprovedCreator({ couponCode: String(couponCode).toUpperCase().trim() })
      : null;
    const linkCreator = creatorCode
      ? await findApprovedCreator({ creatorCode: String(creatorCode).toUpperCase().trim() })
      : null;

    // Preserve link conversion when the link and applied coupon belong to the same creator.
    // A coupon from a different creator remains the stronger attribution signal.
    if (linkCreator && (!couponCreator || sameId(linkCreator._id, couponCreator._id))) {
      creator = linkCreator;
      attributionType = 'link';
      source = creatorCode;
    } else if (couponCreator) {
      creator = couponCreator;
      source = couponCode;
    }

    if (!creator) return null;

    // Creators do not earn commission on their own purchases.
    if (order.user && sameId(order.user, creator.user)) return null;

    // Eligible value: goods after coupon, without GST (admin setting), never shipping or fees.
    const eligibleOrderValue = await commissionBaseFor(order);
    const rate = creatorCommissionRate(creator);
    const commissionAmount = Math.round((eligibleOrderValue * rate) / 100);

    if (commissionAmount <= 0) return null;

    // Money is tracked, but it is not earned until delivery and the return window.
    let transaction;
    try {
      transaction = await CommissionTransaction.create({
        creator: creator._id,
        order: order._id,
        orderNumber: order.orderNumber,
        eligibleOrderValue,
        commissionRate: rate,
        commissionAmount,
        status: 'pending',
        earned: false,
        attributionType,
        notes: `Attributed from ${attributionType}: ${source}`,
        products: linesFromOrder(order, commissionAmount, eligibleOrderValue),
      });
    } catch (err) {
      // Another request attributed this order at the same moment.
      if (err?.code === 11000) return CommissionTransaction.findOne({ order: order._id });
      throw err;
    }

    await incCreator(creator._id, {
      'wallet.pending': commissionAmount,
      'metrics.orders': 1,
      'metrics.sales': eligibleOrderValue,
    });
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
      status: { $in: OPEN_TX_STATUSES },
    });
    if (!transaction) return null;
    return syncCommissionTransaction(transaction);
  } catch (err) {
    console.error('[confirmOrderCommission] Error:', err.message);
    return null;
  }
}

// Take back the whole remaining commission of an order (cancelled, returned or refunded).
// If the money was already released and paid out, the available balance goes below zero
// and is recovered from the creator's next earnings.
async function reverseOrderCommission(orderId, reason = 'Order cancelled or returned') {
  try {
    const transaction = await CommissionTransaction.findOne({
      order: orderId,
      status: { $in: OPEN_TX_STATUSES },
    });
    if (!transaction) return null;

    const amount = Number(transaction.commissionAmount) || 0;
    const updated = await CommissionTransaction.findOneAndUpdate(
      { _id: transaction._id, status: transaction.status },
      {
        $set: {
          status: 'reversed',
          earned: false,
          notes: `${transaction.notes || ''} | Reversed: ${reason}`.trim(),
        },
        $inc: { reversedAmount: amount },
      },
      { new: true }
    );
    if (!updated) return null;

    const inc = {};
    addInc(inc, walletPath(transaction.status), -amount);
    addInc(inc, 'wallet.reversed', amount);
    addInc(inc, 'metrics.orders', -1);
    addInc(inc, 'metrics.sales', -(Number(transaction.eligibleOrderValue) || 0));
    if (transaction.earned !== false) addInc(inc, 'metrics.commissionsEarned', -amount);
    await incCreator(transaction.creator, inc);

    return updated;
  } catch (err) {
    console.error('[reverseOrderCommission] Error:', err.message);
    return null;
  }
}

// Take back only the commission for one returned item; the rest of the order still earns.
async function reverseOrderItemCommission(orderId, orderItemId, reason = 'Item returned') {
  try {
    if (!orderItemId) return reverseOrderCommission(orderId, reason);

    const transaction = await CommissionTransaction.findOne({
      order: orderId,
      status: { $in: OPEN_TX_STATUSES },
    });
    if (!transaction) return null;
    if ((transaction.reversedItems || []).some((id) => sameId(id, orderItemId))) return transaction;

    const order = await Order.findById(orderId).select('items').lean();
    const items = order?.items || [];
    const item = items.find((line) => sameId(line._id, orderItemId));
    if (!item) return reverseOrderCommission(orderId, reason);

    const gross = (line) => (Number(line.price) || 0) * (Number(line.quantity) || 0);
    const alreadyReturned = new Set((transaction.reversedItems || []).map(String));
    const remainingGross = items
      .filter((line) => !alreadyReturned.has(String(line._id)))
      .reduce((sum, line) => sum + gross(line), 0);
    const itemGross = gross(item);

    // The last item left in the order (or one we cannot price) takes back everything.
    if (remainingGross <= 0 || itemGross >= remainingGross) {
      return reverseOrderCommission(orderId, reason);
    }

    const share = itemGross / remainingGross;
    const remainingCommission = Number(transaction.commissionAmount) || 0;
    const commissionCut = Math.min(remainingCommission, Math.round(remainingCommission * share));
    const valueCut = Math.round((Number(transaction.eligibleOrderValue) || 0) * share);

    const updated = await CommissionTransaction.findOneAndUpdate(
      { _id: transaction._id, status: transaction.status, reversedItems: { $ne: item._id } },
      {
        $inc: {
          commissionAmount: -commissionCut,
          eligibleOrderValue: -valueCut,
          reversedAmount: commissionCut,
          'products.$[line].quantity': -(Number(item.quantity) || 0),
          'products.$[line].sales': -valueCut,
          'products.$[line].commissionAmount': -commissionCut,
        },
        $push: { reversedItems: item._id },
        $set: { notes: `${transaction.notes || ''} | Item returned (-₹${commissionCut}): ${reason}`.trim() },
      },
      { new: true, arrayFilters: [{ 'line.product': item.product }] }
    );
    if (!updated) return null;

    const inc = {};
    addInc(inc, walletPath(transaction.status), -commissionCut);
    addInc(inc, 'wallet.reversed', commissionCut);
    addInc(inc, 'metrics.sales', -valueCut);
    if (transaction.earned !== false) addInc(inc, 'metrics.commissionsEarned', -commissionCut);
    await incCreator(transaction.creator, inc);

    return updated;
  } catch (err) {
    console.error('[reverseOrderItemCommission] Error:', err.message);
    return null;
  }
}

// Is this coupon code the audience coupon of the given user's own creator profile?
async function isOwnCreatorCoupon(userId, code) {
  if (!userId || !code) return false;
  return Boolean(await Creator.exists({ user: userId, couponCode: String(code).toUpperCase().trim() }));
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
  toggleCreatorCouponStatusAdmin,
  rejectCouponRequestAdmin,
  updateCreatorSettingsAdmin,
  updateCreatorStatusAdmin,
  listPayoutsAdmin,
  processPayoutAdmin,
  updateFeaturedProductsAdmin,
  getCreatorProductStatsAdmin,
  attributeOrderCommission,
  confirmOrderCommission,
  reverseOrderCommission,
  reverseOrderItemCommission,
  releaseDueCommissions,
  isOwnCreatorCoupon,
};
