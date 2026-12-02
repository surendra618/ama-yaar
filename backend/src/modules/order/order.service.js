const mongoose = require('mongoose');
const Order = require('./order.model');
const Cart = require('../cart/cart.model');
const Product = require('../product/product.model');
const Address = require('../address/address.model');
const Coupon = require('../coupon/coupon.model');
const Payment = require('../payment/payment.model');
const Notification = require('../notification/notification.model');
const User = require('../user/user.model');
const bcrypt = require('bcryptjs');
const ApiError = require('../../utils/ApiError');
const settingService = require('../setting/setting.service');
const { calculateGst } = require('../../utils/gst');
const shiprocketService = require('../shiprocket/shiprocket.service');
const { notifyAdmins } = require('../notification/adminNotifier');
const { decrementAndNotify } = require('../product/lowStock');
const { sendEmail } = require('../../config/mailer');
const Setting = require('../setting/setting.model');
const { withOverdue, overdueQuery } = require('./overdue');
const ReturnRequest = require('../returnRequest/returnRequest.model');
const {
  newOrderTemplate,
  customerOrderConfirmationTemplate,
  customerOrderStatusTemplate,
} = require('../../utils/emailTemplates');
const { emitAdminEvent, emitUserEvent, emitOrderEvent } = require('../../config/socket');
const {
  attributeOrderCommission,
  confirmOrderCommission,
  reverseOrderCommission,
} = require('../creator/creator.service');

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

async function createOrder(userId, payload) {
  const { shippingAddressId, shippingAddress: directAddress, paymentProvider = 'cod', paymentMethod = 'Cash on Delivery', paymentId } = payload;

  let finalUserId = userId;
  let finalAddress = directAddress;

  if (!finalUserId) {
    const cleanPhone = directAddress?.phone?.trim() || '';
    const cleanEmail = payload.email || (cleanPhone ? `${cleanPhone.replace(/\D/g, '')}@guest.ama-yaar.com` : `guest_${Date.now()}@ama-yaar.com`);
    let guestUser = await User.findOne({
      $or: [{ email: cleanEmail }, ...(cleanPhone ? [{ phone: cleanPhone }] : [])]
    });
    if (!guestUser) {
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(`guest_pwd_${Date.now()}`, salt);
      guestUser = await User.create({
        name: directAddress?.fullName || 'Guest Customer',
        email: cleanEmail,
        phone: cleanPhone,
        password: hashedPassword,
        role: 'customer',
      });
    }
    finalUserId = guestUser._id;
  }

  if (!finalAddress && shippingAddressId) {
    const addrDoc = await Address.findOne({ _id: shippingAddressId });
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
    }
  }

  if (!finalAddress || !finalAddress.line1 || !finalAddress.city || !finalAddress.pincode) {
    throw new ApiError(400, 'Valid shipping address is required');
  }

  // Get cart or use payload items
  let cart = finalUserId ? await Cart.findOne({ user: finalUserId }).populate('items.product').populate('coupon') : null;

  // Build items and calculate totals
  let subtotal = 0;
  let mrpTotal = 0;
  const orderItems = [];
  const gstLines = [];

  if (cart && cart.items && cart.items.length > 0) {
    for (const item of cart.items) {
      const product = item.product;
      if (!product || !product.isActive) {
        throw new ApiError(400, `Product "${product?.name || 'Unknown'}" is no longer available`);
      }

      const maxStock = product.variants?.length > 0 && item.variant?.size
        ? (product.variants.find((v) => String(v.size || '').trim().toUpperCase() === String(item.variant.size || '').trim().toUpperCase())?.stock ?? product.stock)
        : product.stock;

      if (maxStock < item.quantity) {
        throw new ApiError(400, `Not enough stock available for "${product.name}"${item.variant?.size ? ` (Size: ${item.variant.size})` : ''}. Only ${maxStock} left in stock.`);
      }

      const price = item.price || product.price;
      const mrp = product.mrp || price;
      subtotal += price * item.quantity;
      mrpTotal += mrp * item.quantity;

      orderItems.push({
        product: product._id,
        name: product.name,
        image: product.images?.[0] || '',
        variant: item.variant,
        quantity: item.quantity,
        price,
      });
      gstLines.push({
        price,
        quantity: item.quantity,
        gstTreatment: product.gstTreatment,
        gstRate: product.gstRate,
      });
    }
  } else if (payload.items && payload.items.length > 0) {
    const defaultProduct = await Product.findOne({});
    for (const item of payload.items) {
      const rawProdId = item.product?._id || item.product || item.productId || item._id;
      const isValidObjectId = rawProdId && mongoose.Types.ObjectId.isValid(rawProdId);
      let product = isValidObjectId ? await Product.findById(rawProdId) : null;
      if (!product) {
        product = defaultProduct;
      }

      const finalProductId = product?._id || (isValidObjectId ? new mongoose.Types.ObjectId(rawProdId) : new mongoose.Types.ObjectId());
      const matchedColor = item.variant?.color && Array.isArray(product?.colorOptions)
        ? product.colorOptions.find((c) => c?.name && String(c.name).trim().toLowerCase() === String(item.variant.color).trim().toLowerCase())
        : null;
      const resolvedProductPrice = matchedColor?.price > 0 ? Number(matchedColor.price) : product?.price;
      const price = Number(item.price || resolvedProductPrice || 0);
      const mrp = Number(item.mrp || product?.mrp || price);
      const qty = Number(item.quantity || 1);
      subtotal += price * qty;
      mrpTotal += mrp * qty;

      orderItems.push({
        product: finalProductId,
        name: item.title || item.name || product?.name || 'Product',
        image: item.image || item.images?.[0] || product?.images?.[0] || '',
        variant: item.variant || { size: item.size || 'M' },
        quantity: qty,
        price,
      });
      gstLines.push({
        price,
        quantity: qty,
        gstTreatment: item.gstTreatment || product?.gstTreatment,
        gstRate: item.gstRate ?? product?.gstRate,
      });
    }
  } else {
    throw new ApiError(400, 'Cart is empty');
  }

  const productDiscount = Math.max(0, mrpTotal - subtotal);
  let couponDiscount = 0;
  let couponCode = null;

  if (cart && cart.coupon && cart.coupon.isActive) {
    const c = cart.coupon;
    if (c.discountType === 'percentage') {
      couponDiscount = (subtotal * c.discountValue) / 100;
      if (c.maxDiscount) couponDiscount = Math.min(couponDiscount, c.maxDiscount);
    } else if (c.discountType === 'fixed') {
      couponDiscount = Math.min(subtotal, c.discountValue);
    }
    couponCode = c.code;

    // Increment usage
    await Coupon.findByIdAndUpdate(c._id, { $inc: { usedCount: 1 } });
  }

  // Delivery charge configuration from admin settings
  let deliverySettings;
  try {
    deliverySettings = await settingService.getDeliverySettings();
  } catch {
    deliverySettings = { deliveryCharge: 49, freeDeliveryThreshold: 500, isFreeDeliveryEnabled: true, isDeliveryFeeActive: true };
  }

  const threshold = deliverySettings?.freeDeliveryThreshold ?? 500;
  const isFreeThreshold = deliverySettings?.isFreeDeliveryEnabled !== false && subtotal >= threshold;
  const isCouponFree = cart?.coupon?.discountType === 'freeDelivery';
  const feeActive = deliverySettings?.isDeliveryFeeActive !== false;
  const baseCharge = feeActive ? (deliverySettings?.deliveryCharge ?? 49) : 0;

  const isFreeDelivery = !feeActive || isFreeThreshold || isCouponFree;
  const deliveryCharge = isFreeDelivery ? 0 : baseCharge;
  const roundedCoupon = Math.round(couponDiscount);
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

  const isOnlinePayment = paymentProvider !== 'cod';
  const paymentStatus = 'pending';
  const initialOrderStatus = isOnlinePayment ? 'pending' : 'placed';

  const order = await Order.create({
    user: finalUserId,
    items: orderItems,
    shippingAddress: finalAddress,
    paymentInfo: {
      provider: paymentProvider,
      paymentId: paymentId || undefined,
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
    platformFee: platformFee.amount,
    platformFeeLabel: platformFee.label,
    total,
    creatorRef: payload.creatorRef || undefined,
  });

  // Check creator affiliate commission attribution
  if (payload.creatorRef || couponCode) {
    attributeOrderCommission({
      order,
      creatorCode: payload.creatorRef,
      couponCode,
    }).catch((err) => console.warn('Creator attribution notice:', err.message));
  }

  // Create payment record
  await Payment.create({
    order: order._id,
    user: finalUserId,
    provider: paymentProvider,
    paymentId: order.paymentInfo.paymentId,
    method: paymentMethod,
    amount: total,
    status: 'pending',
  }).catch(() => {});

  // Reduce product inventory only for confirmed COD orders immediately.
  // For online payments, inventory is reduced upon verified payment.
  if (!isOnlinePayment) {
    for (const item of orderItems) {
      if (item.product) {
        await decrementAndNotify({
          productId: item.product,
          quantity: item.quantity,
          variantSize: item.variant?.size,
        }).catch(() => {});
      }
    }
  }

  // Clear cart only if this was an immediate success (e.g. COD)
  if (!isOnlinePayment) {
    if (cart) {
      cart.items = [];
      cart.coupon = null;
      await cart.save().catch(() => {});
    }
    if (finalUserId) {
      await Cart.findOneAndUpdate(
        { user: finalUserId },
        { $set: { items: [], coupon: null } }
      ).catch(() => {});
    }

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
        address: `${finalAddress?.line1 || ''}, ${finalAddress?.city || ''}, ${finalAddress?.state || ''} - ${finalAddress?.postalCode || ''}`,
        viewUrl: `${process.env.ADMIN_URL || 'http://localhost:5174'}/orders/${order._id}`,
      }),
      text: `New COD order #${order.orderNumber || order._id} for ₹${total} by ${finalAddress?.fullName || 'Customer'}`,
    }).catch(() => {});

    // Send customer order confirmation email for COD / placed order
    trySendCustomerOrderEmail(order, 'confirmation');
  }

  // Auto-push order to Shiprocket if enabled in settings
  if (deliverySettings?.shiprocketEnabled && deliverySettings?.shiprocketAutoCreateOrder) {
    shiprocketService.createShiprocketOrder(order._id).catch((err) => {
      console.warn('Auto Shiprocket order creation error for order', order._id, err.message);
    });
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
  const { page = 1, limit = 10 } = query;
  const skip = (Number(page) - 1) * Number(limit);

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
    filter.$or = [
      { orderNumber: { $regex: search, $options: 'i' } },
      { 'shippingAddress.fullName': { $regex: search, $options: 'i' } },
      { 'shippingAddress.phone': { $regex: search, $options: 'i' } },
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
        revenue: {
          $sum: {
            $cond: [{ $in: ['$status', ['cancelled', 'refunded']] }, 0, '$total'],
          },
        },
        saleOrders: {
          $sum: {
            $cond: [{ $in: ['$status', ['cancelled', 'refunded']] }, 0, 1],
          },
        },
        paid: { $sum: { $cond: [{ $eq: ['$paymentInfo.status', 'paid'] }, 1, 0] } },
        pendingPayment: { $sum: { $cond: [{ $eq: ['$paymentInfo.status', 'pending'] }, 1, 0] } },
        delivered: { $sum: { $cond: [{ $eq: ['$status', 'delivered'] }, 1, 0] } },
      },
    },
  ]);

  const orders = stats?.orders || 0;
  const revenue = stats?.revenue || 0;
  const saleOrders = stats?.saleOrders || 0;
  return {
    orders,
    revenue,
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
  const { status, search, payment, period = 'today', page = 1, limit = 20 } = query;
  const filter = buildAdminOrderFilter({ status, search, period, payment });

  const skip = (Number(page) - 1) * Number(limit);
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
  if (user.role !== 'admin') {
    query.user = user.id;
  }

  const order = await Order.findOne(query)
    .populate('user', 'name email phone')
    .populate('items.product', 'name slug images brand');

  if (!order) throw new ApiError(404, 'Order not found');
  return attachItemReturns(order);
}

async function updateStatus(id, { status, note, trackingNumber }) {
  const order = await Order.findById(id);
  if (!order) throw new ApiError(404, 'Order not found');

  const validStatuses = [
    'placed',
    'pending',
    'confirmed',
    'processing',
    'packed',
    'shipped',
    'out_for_delivery',
    'delivered',
    'cancelled',
    'returned',
    'refunded',
  ];

  if (!validStatuses.includes(status)) {
    throw new ApiError(400, 'Invalid status');
  }

  order.status = status;
  if (status === 'delivered') {
    if (order.paymentInfo.provider === 'cod') {
      order.paymentInfo.status = 'paid';
      await Payment.findOneAndUpdate({ order: id }, { status: 'success' });
    }
    // Confirm creator commission upon successful delivery
    confirmOrderCommission(order._id).catch((err) =>
      console.warn('Commission confirmation notice:', err.message)
    );
  } else if (['cancelled', 'returned', 'refunded'].includes(status)) {
    if (order.paymentInfo) {
      if (order.paymentInfo.status === 'pending' || order.paymentInfo.provider === 'cod') {
        order.paymentInfo.status = 'cancelled';
      }
    }
    // Reverse creator commission if order is cancelled, returned or refunded
    reverseOrderCommission(order._id, note || `Order marked as ${status}`).catch((err) =>
      console.warn('Commission reversal notice:', err.message)
    );
  }

  order.statusHistory.push({
    status,
    note: note || `Order marked as ${status.replace(/_/g, ' ')}`,
    at: new Date(),
  });

  await order.save();

  // Notify user
  await Notification.create({
    user: order.user,
    type: 'order',
    title: `Order Status: ${status.replace(/_/g, ' ').toUpperCase()}`,
    message: `Your order #${order.orderNumber} is now ${status.replace(/_/g, ' ')}. ${note || ''}`,
  }).catch(() => {});

  // Email the customer for every status change.
  trySendCustomerOrderEmail(order, 'status_update', {
    status,
    trackingNumber: trackingNumber || order.shiprocket?.awbCode || order.trackingNumber,
    trackingUrl: order.shiprocket?.trackingUrl || null,
  });

  // Real-time Push to user & live tracking room
  try {
    emitUserEvent(String(order.user), 'order_status_updated', {
      orderId: order._id,
      orderNumber: order.orderNumber,
      status,
      note,
      updatedAt: new Date().toISOString(),
    });
    emitOrderEvent(String(order._id), 'order_tracking_updated', {
      orderId: order._id,
      status,
      note,
      statusHistory: order.statusHistory,
    });
  } catch (_) {}

  // If status is updated to confirmed/processing/shipped/out_for_delivery and not yet in Shiprocket, auto-push
  if (['confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery'].includes(status) && !order.shiprocket?.orderId) {
    shiprocketService.createShiprocketOrder(order._id).catch((err) => {
      console.warn('Auto Shiprocket push on updateStatus error:', err.message);
    });
  }

  return withOverdue(order);
}

async function cancelOrder(id, user, { reason = 'Cancelled by user' }) {
  const query = { _id: id };
  if (user.role !== 'admin') {
    query.user = user.id;
  }

  const order = await Order.findOne(query);
  if (!order) throw new ApiError(404, 'Order not found');

  const cancellable = ['placed', 'pending', 'confirmed', 'processing'];
  if (!cancellable.includes(order.status) && user.role !== 'admin') {
    throw new ApiError(400, `Order cannot be cancelled in "${order.status}" status`);
  }

  order.status = 'cancelled';
  order.cancelReason = reason;
  if (order.paymentInfo) {
    if (order.paymentInfo.status === 'pending' || order.paymentInfo.provider === 'cod' || (order.paymentInfo.method && order.paymentInfo.method.toLowerCase().includes('cash'))) {
      order.paymentInfo.status = 'cancelled';
    } else if (order.paymentInfo.status === 'paid') {
      order.paymentInfo.status = 'refund_pending';
    }
  }
  order.statusHistory.push({
    status: 'cancelled',
    note: `Order cancelled: ${reason}`,
    at: new Date(),
  });

  // Reverse creator commission if order is cancelled
  reverseOrderCommission(order._id, reason).catch((err) =>
    console.warn('Commission reversal on cancel notice:', err.message)
  );

  // Restore inventory
  for (const item of order.items) {
    await Product.findByIdAndUpdate(item.product, {
      $inc: { stock: item.quantity },
    });
    if (item.variant?.size) {
      await Product.updateOne(
        { _id: item.product, 'variants.size': item.variant.size },
        { $inc: { 'variants.$.stock': item.quantity } }
      ).catch(() => {});
    }
  }

  await order.save();

  // Cancel order in Shiprocket if previously pushed
  if (order.shiprocket?.orderId) {
    shiprocketService.cancelShiprocketOrder(order._id).catch((err) => {
      console.warn('Shiprocket cancellation notice:', err.message);
    });
  }

  // Notify User
  await Notification.create({
    user: order.user,
    type: 'order',
    title: 'Order Cancelled',
    message: `Your order #${order.orderNumber} has been cancelled.`,
  }).catch(() => {});

  // Notify Admins about cancelled order
  notifyAdmins({
    event: 'orderCancelled',
    subject: `Order Cancelled: #${order.orderNumber || String(order._id).slice(-6).toUpperCase()}`,
    html: `
      <div style="font-family:sans-serif;max-width:540px;margin:auto;border:1px solid #e2e8f0;border-radius:8px;padding:24px;background:#ffffff">
        <h2 style="color:#e11d48;margin-top:0">⚠️ Order Cancelled</h2>
        <div style="background:#fff1f2;border-left:4px solid #e11d48;padding:12px 16px;margin:16px 0;border-radius:4px">
          <p style="margin:4px 0"><strong>Order Number:</strong> #${order.orderNumber || String(order._id).slice(-6).toUpperCase()}</p>
          <p style="margin:4px 0"><strong>Reason:</strong> ${reason}</p>
          <p style="margin:4px 0"><strong>Total Amount:</strong> ₹${(order.total || 0).toLocaleString('en-IN')}</p>
        </div>
        <a href="${process.env.ADMIN_URL || 'http://localhost:5174'}/orders/${order._id}" style="display:inline-block;padding:10px 18px;background:#e11d48;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600;font-size:13px">
          View Order
        </a>
      </div>
    `,
    text: `Order #${order.orderNumber || order._id} was cancelled. Reason: ${reason}`,
  }).catch(() => {});

  // Send customer order cancellation email
  trySendCustomerOrderEmail(order, 'status_update', { status: 'cancelled' });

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
