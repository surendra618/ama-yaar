const mongoose = require('mongoose');
const Order = require('./order.model');
const Cart = require('../cart/cart.model');
const Product = require('../product/product.model');
const Address = require('../address/address.model');
const Coupon = require('../coupon/coupon.model');
const couponService = require('../coupon/coupon.service');
const productOfferService = require('../productOffer/productOffer.service');
const Payment = require('../payment/payment.model');
const Notification = require('../notification/notification.model');
const User = require('../user/user.model');
const ApiError = require('../../utils/ApiError');
const settingService = require('../setting/setting.service');
const { calculateGst } = require('../../utils/gst');
const shiprocketService = require('../shiprocket/shiprocket.service');
const { notifyAdmins } = require('../notification/adminNotifier');
const { takeStock, returnStock, getAvailableStock, resolveItemPrice } = require('../product/stock');
const { sendEmail } = require('../../config/mailer');
const Setting = require('../setting/setting.model');
const { withOverdue, overdueQuery } = require('./overdue');
const { IS_SALE, NET_REVENUE } = require('./revenue');
const ReturnRequest = require('../returnRequest/returnRequest.model');
const {
  newOrderTemplate,
  customerOrderConfirmationTemplate,
  customerOrderStatusTemplate,
} = require('../../utils/emailTemplates');
const { emitAdminEvent } = require('../../config/socket');
const {
  attributeOrderCommission,
  confirmOrderCommission,
  reverseOrderCommission,
} = require('../creator/creator.service');
const { Creator } = require('../creator/creator.model');

// Check a cart coupon again at the moment the order is placed: it may have expired,
// run out of uses or stopped qualifying since it was added to the cart.
async function assertCouponUsable(coupon, { subtotal, userId, phone = null }) {
  return couponService.assertCouponEligible(coupon, { userId, phone, subtotal, checkMinOrder: true });
}

function isDeliverableEmail(email) {
  if (!email || typeof email !== 'string') return false;
  const value = email.trim().toLowerCase();
  if (!value.includes('@')) return false;
  if (value.includes('@guest.') || value.includes('@mobile.')) return false;
  return true;
}

async function resolveCustomerEmail(order) {
  let email = order?.shippingAddress?.email;
  if (!isDeliverableEmail(email) && order?.user) {
    const userId = order.user._id || order.user;
    const user = await User.findById(userId).select('email').lean();
    email = user?.email;
  }
  return isDeliverableEmail(email) ? email.trim() : '';
}

async function announceCustomerReceipt(order) {
  if (!order?.user) return '';
  const email = await resolveCustomerEmail(order);
  try {
    emitUserEvent(String(order.user._id || order.user), 'order_receipt_ready', {
      orderId: String(order._id),
      orderNumber: order.orderNumber || String(order._id).slice(-6).toUpperCase(),
      total: order.total,
      emailed: Boolean(email),
    });
  } catch (_) {}
  return email;
}

/**
 * Dispatch customer email for order confirmation or status change
 */
async function trySendCustomerOrderEmail(order, type = 'confirmation', extra = {}) {
  try {
    if (!order) return;
    const settings = await Setting.findOne({ key: 'delivery' }).lean();

    if (type === 'confirmation') {
      if (settings?.customerOrderConfirmationEmail === false) return;
      const targetEmail = await resolveCustomerEmail(order);
      if (!targetEmail) return;

      await sendEmail({
        to: targetEmail,
        subject: `Order Confirmed: #${order.orderNumber || String(order._id).slice(-6).toUpperCase()} - AMA-YAAR`,
        html: customerOrderConfirmationTemplate({
          order,
          storeUrl: process.env.CLIENT_URL || 'https://amayaar.in',
        }),
      });
    } else if (type === 'status_update') {
      if (settings?.customerOrderStatusEmail === false) return;
      const targetEmail = await resolveCustomerEmail(order);
      if (!targetEmail) return;

      await sendEmail({
        to: targetEmail,
        subject: `Order #${order.orderNumber || String(order._id).slice(-6).toUpperCase()} Update: ${String(extra.status || '').toUpperCase()} - AMA-YAAR`,
        html: customerOrderStatusTemplate({
          order,
          status: extra.status,
          trackingNumber: extra.trackingNumber || order.shiprocket?.awbCode || order.trackingNumber,
          trackingUrl: extra.trackingUrl || order.shiprocket?.trackingUrl || null,
          storeUrl: process.env.CLIENT_URL || 'https://amayaar.in',
        }),
      });
    }
  } catch (err) {
    console.warn('[order.service] Customer email error:', err.message);
  }
}

const ORDER_PROVIDERS = ['cod', 'razorpay'];

function isAdmin(user) {
  return ['admin', 'superadmin'].includes(user?.role);
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// A new checkout replaces the customer's earlier unpaid online attempts, so their stock is freed.
async function closeEarlierUnpaidOrders(userId) {
  const { changeOrderStatus } = require('./orderStatus');
  const stale = await Order.find({
    user: userId,
    status: 'pending',
    'paymentInfo.provider': { $ne: 'cod' },
    'paymentInfo.status': 'pending',
  }).limit(20);
  for (const old of stale) {
    await changeOrderStatus(old, 'cancelled', {
      note: 'Payment not completed; replaced by a newer checkout',
      source: 'system',
    }).catch((err) => console.warn('Closing earlier unpaid order:', err.message));
  }
}

async function createOrder(userId, payload = {}) {
  const {
    shippingAddressId,
    shippingAddress: directAddress,
    paymentProvider = 'cod',
    paymentMethod = 'Cash on Delivery',
  } = payload;

  if (!userId) throw new ApiError(401, 'Please sign in to place your order.');
  if (!ORDER_PROVIDERS.includes(paymentProvider)) {
    throw new ApiError(400, 'Choose Cash on Delivery or an online payment method.');
  }
  const isOnlinePayment = paymentProvider !== 'cod';
  const finalUserId = userId;
  // Close earlier unpaid online attempts up front so their stock and coupon holds are released before re-checking.
  if (isOnlinePayment) await closeEarlierUnpaidOrders(finalUserId);
  let finalAddress = directAddress;

  if (shippingAddressId) {
    // Only the customer's own saved addresses can be used.
    const addrDoc = await Address.findOne({ _id: shippingAddressId, user: finalUserId });
    if (addrDoc) {
      finalAddress = {
        fullName: addrDoc.fullName,
        phone: addrDoc.phone,
        line1: addrDoc.line1,
        line2: addrDoc.line2,
        city: addrDoc.city,
        state: addrDoc.state,
        pincode: addrDoc.pincode,
        country: addrDoc.country,
        addressType: addrDoc.addressType || 'Home',
      };
    } else if (!directAddress) {
      throw new ApiError(400, 'Selected address was not found. Please choose it again.');
    }
  }

  if (!finalAddress || !finalAddress.line1 || !finalAddress.city || !finalAddress.pincode) {
    throw new ApiError(400, 'Valid shipping address is required');
  }

  // Get cart or use payload items
  const cart = await Cart.findOne({ user: finalUserId }).populate('items.product').populate('coupon');

  let subtotal = 0;
  let mrpTotal = 0;
  const orderItems = [];
  const gstLines = [];

  const addLine = (product, variant, quantity) => {
    const qty = Math.floor(Number(quantity));
    if (!Number.isFinite(qty) || qty < 1) throw new ApiError(400, `Invalid quantity for "${product.name}"`);
    if (getAvailableStock(product, variant) < qty) {
      const left = getAvailableStock(product, variant);
      throw new ApiError(400, left > 0
        ? `Not enough stock available for "${product.name}"${variant?.size ? ` (Size: ${variant.size})` : ''}. Only ${left} left in stock.`
        : `"${product.name}"${variant?.size ? ` (Size: ${variant.size})` : ''} is out of stock.`);
    }
    // Prices always come from the catalog at the moment of ordering.
    const price = resolveItemPrice(product, variant);
    const mrp = Math.max(Number(product.mrp) || 0, price);
    subtotal += price * qty;
    mrpTotal += mrp * qty;
    orderItems.push({
      product: product._id,
      name: product.name,
      image: product.images?.[0] || '',
      variant,
      quantity: qty,
      price,
      hsnCode: product.hsnCode || '',
    });
    gstLines.push({ price, quantity: qty, gstTreatment: product.gstTreatment, gstRate: product.gstRate });
  };

  if (cart && cart.items && cart.items.length > 0) {
    const unavailable = cart.items.filter((item) => !item.product || !item.product.isActive || item.product.isDeleted);
    if (unavailable.length) {
      // Take the unavailable items out so the customer sees a cart they can actually order.
      const names = unavailable.map((item) => item.product?.name).filter(Boolean);
      cart.items = cart.items.filter((item) => !unavailable.includes(item));
      await cart.save().catch(() => {});
      throw new ApiError(400, `${names.length ? names.map((n) => `"${n}"`).join(', ') : 'Some items'} ${unavailable.length === 1 ? 'is' : 'are'} no longer available and ${unavailable.length === 1 ? 'was' : 'were'} removed from your cart. Please review your cart and try again.`);
    }
    for (const item of cart.items) addLine(item.product, item.variant, item.quantity);
  } else if (Array.isArray(payload.items) && payload.items.length > 0) {
    for (const item of payload.items) {
      const rawProdId = item.product?._id || item.product || item.productId || item._id;
      const product = rawProdId && mongoose.Types.ObjectId.isValid(rawProdId) ? await Product.findById(rawProdId) : null;
      if (!product || !product.isActive || product.isDeleted) {
        throw new ApiError(400, `Product "${item.title || item.name || 'Unknown'}" is no longer available`);
      }
      addLine(product, item.variant || (item.size ? { size: item.size } : {}), item.quantity || 1);
    }
  } else {
    throw new ApiError(400, 'Cart is empty');
  }

  const productDiscount = Math.max(0, mrpTotal - subtotal);
  let manualCouponDiscount = 0;
  let manualCouponDoc = null;

  if (cart && cart.coupon) {
    const c = cart.coupon;
    await assertCouponUsable(c, { subtotal, userId: finalUserId, phone: finalAddress?.phone });
    if (c.discountType === 'percentage') {
      manualCouponDiscount = (subtotal * c.discountValue) / 100;
      if (c.maxDiscount) manualCouponDiscount = Math.min(manualCouponDiscount, c.maxDiscount);
    } else if (c.discountType === 'fixed') {
      manualCouponDiscount = Math.min(subtotal, c.discountValue);
    }
    manualCouponDoc = c;
    // The use is counted when the order is placed (COD) or when the payment is verified (online).
  }

  const effectivePaymentMode = paymentProvider === 'cod' ? 'cod' : 'prepaid';
  const discountResolution = await productOfferService.resolveDiscountSelection({
    subtotal,
    manualCouponDiscount,
    manualCoupon: manualCouponDoc,
    paymentMode: effectivePaymentMode,
  });

  const roundedCoupon = discountResolution.effectiveDiscount;
  const couponCode = discountResolution.useManualCoupon && manualCouponDoc ? manualCouponDoc.code : null;
  const autoOfferCode = discountResolution.appliedAutoOffer?.code || null;
  const autoOfferTitle = discountResolution.appliedAutoOffer?.title || null;

  // Preserve creator attribution even when a larger auto-offer replaces a creator coupon.
  let resolvedCreatorRef = payload.creatorRef || undefined;
  if (manualCouponDoc) {
    const couponCreator = await Creator.findOne({
      couponCode: manualCouponDoc.code,
      status: 'approved',
    }).select('creatorCode').lean();
    if (couponCreator?.creatorCode) {
      resolvedCreatorRef = couponCreator.creatorCode;
    }
  }

  // Delivery charge configuration from admin settings
  let deliverySettings;
  try {
    deliverySettings = await settingService.getDeliverySettings();
  } catch {
    deliverySettings = { deliveryCharge: 49, freeDeliveryThreshold: 500, isFreeDeliveryEnabled: true, isDeliveryFeeActive: true };
  }

  const threshold = deliverySettings?.freeDeliveryThreshold ?? 500;
  // Free delivery is judged on what the customer pays for the goods, after the coupon/auto-offer.
  const isFreeThreshold = deliverySettings?.isFreeDeliveryEnabled !== false && (subtotal - roundedCoupon) >= threshold;
  const isCouponFree = discountResolution.useManualCoupon && manualCouponDoc?.discountType === 'freeDelivery';
  const feeActive = deliverySettings?.isDeliveryFeeActive !== false;
  const baseCharge = feeActive ? (deliverySettings?.deliveryCharge ?? 49) : 0;

  const isFreeDelivery = !feeActive || isFreeThreshold || isCouponFree;
  const deliveryCharge = isFreeDelivery ? 0 : baseCharge;
  const platformFee = settingService.computePlatformFee(
    deliverySettings,
    Math.max(0, subtotal - roundedCoupon),
    orderItems.length
  );
  const gst = calculateGst({
    lines: gstLines,
    couponDiscount: roundedCoupon,
    deliveryCharge,
    platformFee: platformFee.amount,
    customerState: finalAddress?.state,
    settings: deliverySettings,
  });
  const total = Math.max(0, Math.round(subtotal - roundedCoupon + deliveryCharge + gst.taxAdded + platformFee.amount));

  // Keep each line's GST and what was paid for it, for invoices, refunds and commission.
  orderItems.forEach((item, index) => {
    const line = gst.lines[index] || {};
    item.gstRate = line.rate ?? 0;
    item.taxableValue = line.taxableValue ?? 0;
    item.taxAmount = line.taxAmount ?? 0;
    item.netPaid = line.netPaid ?? 0;
  });

  const paymentStatus = 'pending';
  const initialOrderStatus = isOnlinePayment ? 'pending' : 'placed';

  // Hold the stock now, for COD and online alike; an unpaid online order gives it back when it is closed.
  const stockLines = orderItems.map((item) => ({
    product: item.product,
    variant: item.variant,
    quantity: item.quantity,
    name: item.name,
  }));
  await takeStock(stockLines);

  // Hold one coupon use now (for COD and online alike) so two buyers cannot exceed usageLimit at the same time.
  let couponCounted = false;
  let order;
  try {
    if (couponCode) {
      couponCounted = await couponService.claimCouponUse(couponCode);
      if (!couponCounted) {
        throw new ApiError(400, `Coupon ${couponCode} has reached its usage limit. Remove it to continue.`);
      }
    }

    order = await Order.create({
      user: finalUserId,
      items: orderItems,
      shippingAddress: finalAddress,
      paymentInfo: {
        provider: paymentProvider,
        method: paymentMethod,
        status: paymentStatus,
      },
      status: initialOrderStatus,
      statusHistory: [
        {
          status: initialOrderStatus,
          note: isOnlinePayment ? 'Order initiated, awaiting online payment confirmation' : 'Order placed via Cash on Delivery',
          at: new Date(),
        },
      ],
      subtotal,
      productDiscount,
      couponDiscount: roundedCoupon,
      couponCode,
      autoOfferCode,
      autoOfferTitle,
      deliveryCharge,
      tax: gst.tax,
      cgst: gst.cgst,
      sgst: gst.sgst,
      igst: gst.igst,
      cgstRate: gst.cgstRate,
      sgstRate: gst.sgstRate,
      igstRate: gst.igstRate,
      gstin: deliverySettings.gstin || '',
      gstLegalName: deliverySettings.gstLegalName || '',
      gstLabel: gst.label,
      gstInclusive: gst.inclusive,
      goodsTax: gst.goodsTax,
      chargesTax: gst.chargesTax,
      chargesInclusive: gst.chargesInclusive,
      goodsValueExGst: gst.goodsValueExGst,
      platformFee: platformFee.amount,
      platformFeeLabel: platformFee.label,
      total,
      couponCounted,
      stockDeducted: true,
      creatorRef: resolvedCreatorRef,
    });
  } catch (err) {
    await returnStock(stockLines);
    if (couponCounted) {
      await Coupon.updateOne({ code: couponCode, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } }).catch(() => {});
    }
    throw err;
  }

  // Creator commission: COD orders now; online orders once the payment is verified.
  if (!isOnlinePayment && (resolvedCreatorRef || couponCode)) {
    attributeOrderCommission({
      order,
      creatorCode: resolvedCreatorRef,
      couponCode,
    }).catch((err) => console.warn('Creator attribution notice:', err.message));
  }

  await Payment.create({
    order: order._id,
    user: finalUserId,
    provider: paymentProvider,
    method: paymentMethod,
    amount: total,
    status: 'pending',
  }).catch((err) => console.warn('Payment record notice:', err.message));

  // Clear cart only if this was an immediate success (e.g. COD)
  if (!isOnlinePayment) {
    await Cart.findOneAndUpdate(
      { user: finalUserId },
      { $set: { items: [], coupon: null } }
    ).catch(() => {});

    // Create user notification for COD
    const receiptEmail = await resolveCustomerEmail(order);
    await Notification.create({
      user: finalUserId,
      type: 'order',
      title: 'Your receipt is ready',
      message: receiptEmail
        ? `Order #${order.orderNumber || order._id} receipt is ready to download. A copy was sent to ${receiptEmail}.`
        : `Order #${order.orderNumber || order._id} receipt is ready to download from your orders.`,
    }).catch(() => {});
    announceCustomerReceipt(order).catch(() => {});

    // Notify Admins about new COD order
    notifyAdmins({
      event: 'newOrder',
      subject: `New Order Placed: #${order.orderNumber || String(order._id).slice(-6).toUpperCase()} (₹${total})`,
      html: newOrderTemplate({
        orderNumber: order.orderNumber || String(order._id).slice(-6).toUpperCase(),
        customerName: finalAddress?.fullName || 'Customer',
        customerPhone: finalAddress?.phone || 'No phone',
        total,
        itemCount: orderItems.length,
        paymentMethod,
        paymentStatus,
        address: `${finalAddress?.line1 || ''}, ${finalAddress?.city || ''}, ${finalAddress?.state || ''} - ${finalAddress?.pincode || ''}`,
        viewUrl: `${process.env.ADMIN_URL || 'http://localhost:5174'}/orders/${order._id}`,
      }),
      text: `New COD order #${order.orderNumber || order._id} for ₹${total} by ${finalAddress?.fullName || 'Customer'}`,
    }).catch(() => {});

    // Send customer order confirmation email for COD / placed order
    trySendCustomerOrderEmail(order, 'confirmation');

    // Auto-push to Shiprocket if enabled. Online orders are pushed once they are paid.
    if (deliverySettings?.shiprocketEnabled && deliverySettings?.shiprocketAutoCreateOrder) {
      shiprocketService.createShiprocketOrder(order._id).catch((err) => {
        console.warn('Auto Shiprocket order creation error for order', order._id, err.message);
      });
    }
  }

  // Real-time broadcast for Admin dashboard orders list & badge
  try {
    emitAdminEvent('order_placed', {
      orderId: order._id,
      orderNumber: order.orderNumber,
      total,
      paymentMethod,
      customerName: finalAddress?.fullName || 'Customer',
      createdAt: order.createdAt,
    });
  } catch (_) {}

  return order;
}

async function listUserOrders(userId, query = {}) {
  const page = Math.max(1, Math.floor(Number(query.page)) || 1);
  const limit = Math.min(50, Math.max(1, Math.floor(Number(query.limit)) || 10));
  const skip = (page - 1) * limit;

  const total = await Order.countDocuments({ user: userId });
  const orders = await Order.find({ user: userId })
    .populate('items.product', 'name slug images')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(Number(limit));

  return {
    orders,
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total,
      pages: Math.ceil(total / Number(limit)),
    },
  };
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function startOfIstDay(date = new Date()) {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST_OFFSET_MS);
}

function adminOrderDateRange(period = 'today') {
  const startToday = startOfIstDay();
  const day = 24 * 60 * 60 * 1000;
  if (period === 'yesterday') {
    return { $gte: new Date(startToday.getTime() - day), $lt: startToday };
  }
  if (period === 'last7') return { $gte: new Date(startToday.getTime() - 6 * day) };
  if (period === 'last30') return { $gte: new Date(startToday.getTime() - 29 * day) };
  if (period === 'thisMonth') {
    const ist = new Date(Date.now() + IST_OFFSET_MS);
    return { $gte: new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - IST_OFFSET_MS) };
  }
  if (period === 'all') return null;
  return { $gte: startToday, $lt: new Date(startToday.getTime() + day) };
}

function buildAdminOrderFilter({ status, search, period = 'today', payment } = {}) {
  const filter = {};
  if (status !== 'overdue') {
    const createdAt = adminOrderDateRange(period);
    if (createdAt) filter.createdAt = createdAt;
  }

  if (status === 'overdue') {
    Object.assign(filter, overdueQuery());
  } else if (status && status !== 'all') {
    filter.status = status;
  }

  if (payment === 'paid' || payment === 'pending') {
    filter['paymentInfo.status'] = payment;
  } else if (payment === 'cod') {
    filter['paymentInfo.provider'] = 'cod';
  } else if (payment === 'online') {
    filter['paymentInfo.provider'] = { $ne: 'cod' };
  }

  if (search) {
    const pattern = escapeRegex(String(search).trim().slice(0, 100));
    filter.$or = [
      { orderNumber: { $regex: pattern, $options: 'i' } },
      { 'shippingAddress.fullName': { $regex: pattern, $options: 'i' } },
      { 'shippingAddress.phone': { $regex: pattern, $options: 'i' } },
    ];
  }

  return filter;
}

async function adminOrderKpis(filter) {
  const [stats] = await Order.aggregate([
    { $match: filter },
    {
      $group: {
        _id: null,
        orders: { $sum: 1 },
        // Paid online + COD orders, not cancelled/returned/refunded, minus refunds.
        revenue: { $sum: { $cond: [IS_SALE, NET_REVENUE, 0] } },
        gst: { $sum: { $cond: [IS_SALE, { $ifNull: ['$tax', 0] }, 0] } },
        saleOrders: { $sum: { $cond: [IS_SALE, 1, 0] } },
        paid: { $sum: { $cond: [{ $eq: ['$paymentInfo.status', 'paid'] }, 1, 0] } },
        pendingPayment: { $sum: { $cond: [{ $eq: ['$paymentInfo.status', 'pending'] }, 1, 0] } },
        delivered: { $sum: { $cond: [{ $eq: ['$status', 'delivered'] }, 1, 0] } },
      },
    },
  ]);

  const orders = stats?.orders || 0;
  const revenue = Math.round(stats?.revenue || 0);
  const saleOrders = stats?.saleOrders || 0;
  const gst = Math.round(stats?.gst || 0);
  return {
    orders,
    revenue,
    gst,
    revenueExGst: Math.max(0, revenue - gst),
    avgOrderValue: saleOrders ? Math.round(revenue / saleOrders) : 0,
    paid: stats?.paid || 0,
    pendingPayment: stats?.pendingPayment || 0,
    delivered: stats?.delivered || 0,
  };
}

async function attachItemReturns(orders) {
  const list = Array.isArray(orders) ? orders : [orders];
  const ids = list.map((order) => order?._id).filter(Boolean);
  const returns = ids.length
    ? await ReturnRequest.find({ order: { $in: ids } }).sort({ createdAt: -1 }).lean()
    : [];
  const latestByItem = new Map();
  returns.forEach((ret) => {
    const key = `${ret.order}:${ret.orderItem}`;
    if (!latestByItem.has(key)) latestByItem.set(key, ret);
  });

  const mapped = list.map((order) => {
    const doc = withOverdue(order);
    doc.items = (doc.items || []).map((item) => {
      const ret = latestByItem.get(`${doc._id}:${item._id}`);
      return {
        ...item,
        returnStatus: ret?.status || null,
        returnReason: ret?.reason || null,
      };
    });
    return doc;
  });
  return Array.isArray(orders) ? mapped : mapped[0];
}

async function listAdminOrders(query = {}) {
  const { status, search, payment, period = 'today' } = query;
  const page = Math.max(1, Math.floor(Number(query.page)) || 1);
  const limit = Math.min(100, Math.max(1, Math.floor(Number(query.limit)) || 20));
  const filter = buildAdminOrderFilter({ status, search, period, payment });

  const skip = (page - 1) * limit;
  const [total, orders, kpis, overdueCount] = await Promise.all([
    Order.countDocuments(filter),
    Order.find(filter)
      .populate('user', 'name email phone')
      .populate('items.product', 'name slug images')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit)),
    adminOrderKpis(filter),
    Order.countDocuments(overdueQuery()),
  ]);

  return {
    orders: await attachItemReturns(orders),
    kpis,
    overdueCount,
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total,
      pages: Math.ceil(total / Number(limit)) || 1,
    },
  };
}

async function getById(id, user) {
  const query = { _id: id };
  if (!isAdmin(user)) {
    query.user = user.id;
  }

  const order = await Order.findOne(query)
    .populate('user', 'name email phone')
    .populate('items.product', 'name slug images brand');

  if (!order) throw new ApiError(404, 'Order not found');
  return attachItemReturns(order);
}

async function updateStatus(id, { status, note, trackingNumber } = {}) {
  const { changeOrderStatus } = require('./orderStatus');
  const { order } = await changeOrderStatus(id, status, { note, trackingNumber, source: 'admin' });
  return withOverdue(order);
}

async function cancelOrder(id, user, { reason = 'Cancelled by user' } = {}) {
  const admin = isAdmin(user);
  const query = { _id: id };
  if (!admin) query.user = user.id;

  const order = await Order.findOne(query);
  if (!order) throw new ApiError(404, 'Order not found');
  if (order.status === 'cancelled') throw new ApiError(400, 'This order is already cancelled.');

  const cancellable = ['placed', 'pending', 'confirmed', 'processing'];
  if (!admin && !cancellable.includes(order.status)) {
    throw new ApiError(400, `Order cannot be cancelled in "${order.status}" status`);
  }

  const { changeOrderStatus } = require('./orderStatus');
  await changeOrderStatus(order, 'cancelled', {
    note: `Order cancelled: ${reason}`,
    source: admin ? 'admin' : 'customer',
  });
  order.cancelReason = reason;
  await order.save();

  // Notify Admins about cancelled order
  notifyAdmins({
    event: 'orderCancelled',
    subject: `Order Cancelled: #${order.orderNumber || String(order._id).slice(-6).toUpperCase()}`,
    html: `
      <div style="font-family:sans-serif;max-width:540px;margin:auto;border:1px solid #e2e8f0;border-radius:8px;padding:24px;background:#ffffff">
        <h2 style="color:#e11d48;margin-top:0">⚠️ Order Cancelled</h2>
        <div style="background:#fff1f2;border-left:4px solid #e11d48;padding:12px 16px;margin:16px 0;border-radius:4px">
          <p style="margin:4px 0"><strong>Order Number:</strong> #${order.orderNumber || String(order._id).slice(-6).toUpperCase()}</p>
          <p style="margin:4px 0"><strong>Reason:</strong> ${String(reason).replace(/[<>&]/g, '')}</p>
          <p style="margin:4px 0"><strong>Total Amount:</strong> ₹${(order.total || 0).toLocaleString('en-IN')}</p>
          <p style="margin:4px 0"><strong>Payment:</strong> ${String(order.paymentInfo?.status || '').replace(/_/g, ' ')}</p>
        </div>
        <a href="${process.env.ADMIN_URL || 'http://localhost:5174'}/orders/${order._id}" style="display:inline-block;padding:10px 18px;background:#e11d48;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600;font-size:13px">
          View Order
        </a>
      </div>
    `,
    text: `Order #${order.orderNumber || order._id} was cancelled. Reason: ${reason}`,
  }).catch(() => {});

  return order;
}

module.exports = {
  createOrder,
  listUserOrders,
  listAdminOrders,
  getById,
  updateStatus,
  cancelOrder,
  trySendCustomerOrderEmail,
  announceCustomerReceipt,
  resolveCustomerEmail,
};
