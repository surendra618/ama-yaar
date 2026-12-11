const Razorpay = require('razorpay');
const crypto = require('crypto');
const Payment = require('./payment.model');
const Order = require('../order/order.model');
const Cart = require('../cart/cart.model');
const { claimCouponUse } = require('../coupon/coupon.service');
const Notification = require('../notification/notification.model');
const { notifyAdmins } = require('../notification/adminNotifier');
const { newOrderTemplate } = require('../../utils/emailTemplates');
const { attributeOrderCommission } = require('../creator/creator.service');
const { takeStock, wasStockDeducted } = require('../product/stock');
const { refundableRemaining, round2 } = require('../order/orderMoney');
const ApiError = require('../../utils/ApiError');
const env = require('../../config/env');

const PAID_STATES = ['paid', 'refund_pending', 'refunded'];

// Test payments happen only when PAYMENT_MODE says so; payment ids never switch it on.
function isFakeMode() {
  return ['fake', 'mock'].includes(String(env.paymentMode || '').toLowerCase());
}

if (isFakeMode() && env.nodeEnv === 'production') {
  console.warn('[payment] WARNING: PAYMENT_MODE is "fake" in production. Every online payment is approved without money being taken.');
}

function razorpayClient() {
  const keyId = (env.razorpay.keyId || '').trim();
  const keySecret = (env.razorpay.keySecret || '').trim();
  if (!keyId || !keySecret) {
    throw new ApiError(500, 'Razorpay keys (RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET) are missing for real payment mode.');
  }
  return { client: new Razorpay({ key_id: keyId, key_secret: keySecret }), keyId, keySecret };
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a || ''));
  const right = Buffer.from(String(b || ''));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function isAdmin(user) {
  return ['admin', 'superadmin'].includes(user?.role);
}

function assertOwner(order, user) {
  if (!user) throw new ApiError(401, 'Please sign in to pay for this order.');
  if (!isAdmin(user) && String(order.user) !== String(user.id || user._id)) {
    throw new ApiError(404, 'Order not found');
  }
}

async function list(query = {}) {
  const { status, provider, page = 1, limit = 20 } = query;
  const filter = {};
  if (status) filter.status = status;
  if (provider) filter.provider = provider;

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));
  const total = await Payment.countDocuments(filter);
  const payments = await Payment.find(filter)
    .populate('user', 'name email phone')
    .populate('order', 'orderNumber total status')
    .sort({ createdAt: -1 })
    .skip((pageNum - 1) * limitNum)
    .limit(limitNum);

  return {
    payments,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum) || 1,
    },
  };
}

async function getById(id) {
  const doc = await Payment.findById(id)
    .populate('user', 'name email')
    .populate('order');
  if (!doc) throw new ApiError(404, 'Payment record not found');
  return doc;
}

// Start (or restart) payment for one order. The amount always comes from the order, never the browser.
async function createPaymentOrder({ orderId } = {}, user) {
  if (!orderId) throw new ApiError(400, 'Order is required to start a payment.');
  const order = await Order.findById(orderId);
  if (!order) throw new ApiError(404, 'Order not found');
  assertOwner(order, user);

  if (order.paymentInfo?.provider === 'cod') throw new ApiError(400, 'This is a Cash on Delivery order.');
  if (PAID_STATES.includes(order.paymentInfo?.status)) throw new ApiError(400, 'This order is already paid.');
  if (order.status === 'cancelled') throw new ApiError(400, 'This order was closed. Please place your order again.');

  const amount = Math.round(Number(order.total) * 100);
  if (!(amount > 0)) throw new ApiError(400, 'This order has nothing to pay.');

  // Retrying the same order reuses its Razorpay order.
  const reuse = order.paymentInfo.gatewayOrderId && order.paymentInfo.gatewayAmount === amount;

  if (isFakeMode()) {
    if (!reuse) {
      order.paymentInfo.gatewayOrderId = `order_mock_${order._id}_${Date.now()}`;
      order.paymentInfo.gatewayAmount = amount;
      await order.save();
    }
    return {
      id: order.paymentInfo.gatewayOrderId,
      amount,
      currency: 'INR',
      receipt: order.orderNumber,
      keyId: 'rzp_test_mock',
      isMock: true,
      mode: 'fake',
    };
  }

  const { client, keyId } = razorpayClient();
  if (!reuse) {
    try {
      const razorpayOrder = await client.orders.create({
        amount,
        currency: 'INR',
        receipt: String(order.orderNumber || order._id).slice(0, 40),
        notes: { orderId: String(order._id) },
      });
      order.paymentInfo.gatewayOrderId = razorpayOrder.id;
      order.paymentInfo.gatewayAmount = razorpayOrder.amount;
      await order.save();
    } catch (err) {
      console.error('Razorpay order creation failed:', err.error || err.message);
      throw new ApiError(502, `Razorpay error: ${err.error?.description || err.message}`);
    }
  }

  return {
    id: order.paymentInfo.gatewayOrderId,
    amount: order.paymentInfo.gatewayAmount,
    currency: 'INR',
    receipt: order.orderNumber,
    keyId,
    isMock: false,
    mode: 'real',
  };
}

async function pushPaidOrderToShiprocket(order) {
  try {
    const settingService = require('../setting/setting.service');
    const settings = await settingService.getDeliverySettings();
    if (settings?.shiprocketEnabled && settings?.shiprocketAutoCreateOrder && !order.shiprocket?.orderId) {
      const shiprocketService = require('../shiprocket/shiprocket.service');
      shiprocketService.createShiprocketOrder(order._id).catch((err) => {
        console.warn('Auto Shiprocket push after payment:', err.message);
      });
    }
  } catch (err) {
    console.warn('Shiprocket auto push check failed:', err.message);
  }
}

/**
 * Record that an order's online payment succeeded. Safe to call more than once
 * (browser confirmation, webhook and the pending-payment job may all report the same payment):
 * only the first call changes anything.
 */
async function markOrderPaid(orderId, { paymentId, method, source = 'verify' } = {}) {
  const before = await Order.findById(orderId);
  if (!before) throw new ApiError(404, 'Order not found');

  const order = await Order.findOneAndUpdate(
    { _id: orderId, 'paymentInfo.status': { $nin: PAID_STATES } },
    {
      $set: {
        'paymentInfo.status': 'paid',
        'paymentInfo.paymentId': paymentId,
        'paymentInfo.provider': 'razorpay',
        'paymentInfo.paidAt': new Date(),
        ...(method ? { 'paymentInfo.method': method } : {}),
      },
    },
    { new: true }
  );
  if (!order) return { order: before, alreadyPaid: true };

  const reopened = order.status === 'cancelled';
  if (['pending', 'placed', 'cancelled'].includes(order.status)) {
    order.status = 'confirmed';
    order.cancelReason = undefined;
    order.statusHistory.push({
      status: 'confirmed',
      note: reopened
        ? 'Payment received after the order was closed, so the order was reopened'
        : `Payment received (${source})`,
      at: new Date(),
    });
  }

  // The order needs its stock again if it gave it back (closed before the payment arrived)
  // or never took it (older orders took stock only after payment).
  if (!wasStockDeducted(order)) {
    await takeStock(order.items.map((item) => ({
      product: item.product,
      variant: item.variant,
      quantity: item.quantity,
      name: item.name,
    })), { force: true }).catch((err) => console.warn('Stock on payment:', err.message));
  }
  order.stockDeducted = true;

  // Count the coupon use once the payment succeeds (guarded so usageLimit is never exceeded).
  if (order.couponCode && !order.couponCounted) {
    const claimed = await claimCouponUse(order.couponCode).catch(() => false);
    if (claimed) {
      order.couponCounted = true;
    } else {
      console.warn(`[payment] Coupon ${order.couponCode} limit already reached on order ${order.orderNumber}`);
    }
  }

  await order.save();

  await Payment.findOneAndUpdate(
    { order: order._id },
    {
      order: order._id,
      user: order.user,
      amount: order.total,
      provider: 'razorpay',
      method: method || order.paymentInfo.method,
      paymentId,
      status: 'success',
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).catch((err) => console.warn('Payment record notice:', err.message));

  if (order.user && !reopened) {
    await Cart.findOneAndUpdate({ user: order.user }, { $set: { items: [], coupon: null } }).catch(() => {});
  }

  const { trySendCustomerOrderEmail, announceCustomerReceipt, resolveCustomerEmail } = require('../order/order.service');
  const receiptEmail = await resolveCustomerEmail(order);
  await Notification.create({
    user: order.user,
    type: 'order',
    title: 'Your receipt is ready',
    message: receiptEmail
      ? `Payment received for order #${order.orderNumber || order._id}. Your receipt was sent to ${receiptEmail} and is ready to download.`
      : `Payment received for order #${order.orderNumber || order._id}. Your receipt is ready to download from your orders.`,
  }).catch(() => {});
  announceCustomerReceipt(order).catch(() => {});
  trySendCustomerOrderEmail(order, 'confirmation');

  if (order.creatorRef || order.couponCode) {
    attributeOrderCommission({
      order,
      creatorCode: order.creatorRef,
      couponCode: order.couponCode,
    }).catch((err) => console.warn('Creator attribution notice on payment:', err.message));
  }

  notifyAdmins({
    event: 'newOrder',
    subject: `New Paid Order: #${order.orderNumber || String(order._id).slice(-6).toUpperCase()} (₹${order.total})`,
    html: newOrderTemplate({
      orderNumber: order.orderNumber || String(order._id).slice(-6).toUpperCase(),
      customerName: order.shippingAddress?.fullName || 'Customer',
      customerPhone: order.shippingAddress?.phone || 'No phone',
      total: order.total,
      itemCount: order.items?.length || 1,
      paymentMethod: method || 'Razorpay Online',
      paymentStatus: 'paid',
      address: `${order.shippingAddress?.line1 || ''}, ${order.shippingAddress?.city || ''}, ${order.shippingAddress?.state || ''} - ${order.shippingAddress?.pincode || ''}`,
    }),
    text: `New paid order #${order.orderNumber || order._id} (₹${order.total})${reopened ? ' (reopened after late payment)' : ''}`,
  }).catch(() => {});

  pushPaidOrderToShiprocket(order);

  return { order, alreadyPaid: false };
}

// The browser reports a finished Razorpay checkout. It must match the Razorpay order made for this order.
async function verifyPayment({ razorpay_order_id, razorpay_payment_id, razorpay_signature, orderId, method = 'Razorpay Online' } = {}, user) {
  if (!orderId) throw new ApiError(400, 'Order is required to confirm a payment.');
  const order = await Order.findById(orderId);
  if (!order) throw new ApiError(404, 'Order not found');
  assertOwner(order, user);

  if (PAID_STATES.includes(order.paymentInfo?.status)) {
    return { verified: true, paymentId: order.paymentInfo.paymentId, alreadyPaid: true };
  }

  const expectedOrderId = order.paymentInfo?.gatewayOrderId;
  if (!expectedOrderId || !safeEqual(razorpay_order_id, expectedOrderId)) {
    throw new ApiError(400, 'This payment does not belong to this order.');
  }
  if (!razorpay_payment_id) throw new ApiError(400, 'Payment id is missing.');

  if (!isFakeMode()) {
    const keySecret = (env.razorpay.keySecret || '').trim();
    if (!keySecret) throw new ApiError(500, 'Razorpay secret (RAZORPAY_KEY_SECRET) is missing for real payment mode.');
    const expected = crypto
      .createHmac('sha256', keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');
    if (!razorpay_signature || !safeEqual(expected, razorpay_signature)) {
      throw new ApiError(400, 'Invalid payment signature. Verification failed.');
    }
  }

  await markOrderPaid(order._id, { paymentId: razorpay_payment_id, method, source: 'checkout' });
  return { verified: true, paymentId: razorpay_payment_id };
}

// Razorpay server-to-server events: confirm payments even if the customer closed the tab.
async function handleWebhook({ rawBody, signature, body } = {}) {
  const secret = (env.razorpay.webhookSecret || '').trim();
  if (!secret) {
    console.warn('[payment] Razorpay webhook received but RAZORPAY_WEBHOOK_SECRET is not set; ignored.');
    return { received: true, ignored: 'Webhook secret not configured' };
  }
  const expected = crypto.createHmac('sha256', secret).update(rawBody || '').digest('hex');
  if (!rawBody || !signature || !safeEqual(expected, signature)) {
    throw new ApiError(401, 'Invalid webhook signature');
  }

  const event = body?.event;
  const payment = body?.payload?.payment?.entity;
  if (!['payment.captured', 'order.paid'].includes(event) || !payment?.order_id) {
    return { received: true };
  }

  const order = await Order.findOne({ 'paymentInfo.gatewayOrderId': payment.order_id });
  if (!order) return { received: true, note: 'Order not matched' };
  if (Number(payment.amount) !== Number(order.paymentInfo.gatewayAmount)) {
    console.warn(`[payment] Webhook amount ${payment.amount} does not match order ${order.orderNumber}`);
    return { received: true, note: 'Amount mismatch' };
  }

  await markOrderPaid(order._id, {
    paymentId: payment.id,
    method: payment.method ? `Razorpay ${String(payment.method).toUpperCase()}` : undefined,
    source: 'webhook',
  });
  return { received: true };
}

// Ask Razorpay whether a still-pending order was paid. Returns 'paid', 'processing' or 'unpaid'.
async function checkGatewayPayment(order) {
  if (isFakeMode() || !order.paymentInfo?.gatewayOrderId) return 'unpaid';
  const { client } = razorpayClient();
  const result = await client.orders.fetchPayments(order.paymentInfo.gatewayOrderId);
  const payments = result?.items || [];
  const captured = payments.find((p) => p.status === 'captured' && Number(p.amount) === Number(order.paymentInfo.gatewayAmount));
  if (captured) {
    await markOrderPaid(order._id, {
      paymentId: captured.id,
      method: captured.method ? `Razorpay ${String(captured.method).toUpperCase()}` : undefined,
      source: 'payment check',
    });
    return 'paid';
  }
  if (payments.some((p) => p.status === 'authorized' || p.status === 'created')) return 'processing';
  return 'unpaid';
}

// Send money back through Razorpay (or record a test refund). Adds to order.refundedAmount.
// Returns { ok, refundId, manual, error }. COD payments are refunded outside the gateway (manual).
async function sendRefund(order, amount, notes = {}) {
  const info = order.paymentInfo || {};
  const value = round2(amount);
  if (!(value > 0)) return { ok: false, error: 'Nothing to refund' };
  if (value > refundableRemaining(order) + 0.001) {
    return { ok: false, error: `Only ₹${refundableRemaining(order)} of this order can still be refunded.` };
  }
  if (info.provider === 'cod') return { ok: false, manual: true };

  let refundId;
  if (isFakeMode() || String(info.paymentId || '').startsWith('pay_mock_')) {
    refundId = `rfnd_mock_${Date.now()}`;
  } else {
    try {
      const { client } = razorpayClient();
      const refund = await client.payments.refund(info.paymentId, {
        amount: Math.round(value * 100),
        notes: { orderId: String(order._id), orderNumber: String(order.orderNumber || ''), ...notes },
      });
      refundId = refund.id;
    } catch (err) {
      return { ok: false, error: err.error?.description || err.message };
    }
  }
  order.refundedAmount = round2((Number(order.refundedAmount) || 0) + value);
  return { ok: true, refundId };
}

// Give back whatever is left of an online payment (cancel / full refund).
// Returns the payment status the order should show.
async function refundOrderPayment(order) {
  const info = order.paymentInfo || {};
  if (info.status === 'refunded') return 'refunded';
  if (!PAID_STATES.includes(info.status)) return info.status;

  const remaining = refundableRemaining(order);
  if (remaining <= 0) return 'refunded';

  // Cash was collected by the courier; the refund is handled outside the gateway.
  if (info.provider === 'cod') return 'refund_pending';

  const result = await sendRefund(order, remaining, { reason: 'order refund' });
  if (!result.ok) {
    order.paymentInfo.refundError = result.error;
    console.warn(`[payment] Refund failed for order ${order.orderNumber}:`, result.error);
    return 'refund_pending';
  }
  order.paymentInfo.refundId = result.refundId;
  order.paymentInfo.refundError = undefined;
  await Payment.updateOne({ order: order._id }, { $set: { status: 'refunded' } }).catch(() => {});
  return 'refunded';
}

module.exports = {
  list,
  getById,
  createPaymentOrder,
  verifyPayment,
  handleWebhook,
  markOrderPaid,
  checkGatewayPayment,
  refundOrderPayment,
  sendRefund,
  isFakeMode,
};
