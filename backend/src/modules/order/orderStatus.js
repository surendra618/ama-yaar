const Order = require('./order.model');
const Payment = require('../payment/payment.model');
const Coupon = require('../coupon/coupon.model');
const Notification = require('../notification/notification.model');
const ApiError = require('../../utils/ApiError');
const { returnStock, wasStockDeducted } = require('../product/stock');
const { confirmOrderCommission, reverseOrderCommission } = require('../creator/creator.service');
const { emitUserEvent, emitOrderEvent } = require('../../config/socket');

// Where an order may go from each status. Anything else is refused.
const STATUS_FLOW = {
  pending: ['confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled'],
  placed: ['confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled'],
  confirmed: ['processing', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled'],
  processing: ['packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled'],
  packed: ['shipped', 'out_for_delivery', 'delivered', 'cancelled'],
  shipped: ['out_for_delivery', 'delivered', 'returned', 'cancelled'],
  out_for_delivery: ['shipped', 'delivered', 'returned', 'cancelled'],
  delivered: ['returned', 'refunded'],
  returned: ['refunded'],
  cancelled: ['refunded'],
  refunded: [],
};

const ALL_STATUSES = Object.keys(STATUS_FLOW);
const PAID_STATES = ['paid', 'refund_pending', 'refunded'];

function label(status) {
  return String(status || '').replace(/_/g, ' ');
}

function orderLines(order) {
  return (order.items || []).map((item) => ({
    product: item.product?._id || item.product,
    variant: item.variant,
    quantity: item.quantity,
    name: item.name,
  }));
}

// Give stock back once; a second cancel of the same order changes nothing.
async function releaseStock(order) {
  if (!wasStockDeducted(order)) {
    order.stockDeducted = false;
    return;
  }
  const claimed = await Order.updateOne(
    { _id: order._id, stockDeducted: { $ne: false } },
    { $set: { stockDeducted: false } }
  );
  order.stockDeducted = false;
  if (claimed.modifiedCount) await returnStock(orderLines(order));
}

// Give a coupon use back when an order that used it is cancelled.
async function releaseCouponUse(order) {
  if (!order?.couponCounted || !order.couponCode) return;
  await Coupon.updateOne({ code: order.couponCode, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } });
  order.couponCounted = false;
}

function refundPayment(order) {
  // Required here to avoid a load-order loop (payment.service loads order.service).
  return require('../payment/payment.service').refundOrderPayment(order);
}

/**
 * Move an order to a new status and do everything that goes with it
 * (stock, coupon, payment, refund, creator commission, Shiprocket, customer notices).
 *
 * source: 'admin' | 'customer' | 'shiprocket' | 'system'
 *  - shiprocket: moves that do not fit are ignored instead of refused (courier events can arrive late)
 *  - system: no customer notices (used for closing unpaid checkouts)
 */
async function changeOrderStatus(orderOrId, status, { note, source = 'admin', trackingNumber } = {}) {
  if (!ALL_STATUSES.includes(status)) throw new ApiError(400, 'Invalid status');

  const order = orderOrId?._id && typeof orderOrId.save === 'function'
    ? orderOrId
    : await Order.findById(orderOrId);
  if (!order) throw new ApiError(404, 'Order not found');

  const from = order.status;
  if (from === status) return { order, changed: false };

  const lenient = source === 'shiprocket';
  const refuse = (message) => {
    if (lenient) return { order, changed: false, ignored: message };
    throw new ApiError(400, message);
  };

  if (!(STATUS_FLOW[from] || []).includes(status)) {
    return refuse(`An order that is ${label(from)} cannot be marked ${label(status)}.`);
  }

  const isCod = order.paymentInfo?.provider === 'cod';
  const isPaid = PAID_STATES.includes(order.paymentInfo?.status);
  if (!isCod && !isPaid && status !== 'cancelled') {
    return refuse('This order has not been paid yet. Only cancelling is possible until payment is received.');
  }

  order.status = status;

  if (status === 'delivered' && isCod) {
    order.paymentInfo.status = 'paid';
    order.paymentInfo.paidAt = order.paymentInfo.paidAt || new Date();
    await Payment.findOneAndUpdate({ order: order._id }, { status: 'success' }).catch(() => {});
  }

  if (status === 'cancelled') {
    if (note) order.cancelReason = note;
    await releaseStock(order);
    await releaseCouponUse(order).catch((err) => console.warn('Coupon release notice:', err.message));
    if (isPaid) {
      order.paymentInfo.status = await refundPayment(order);
    } else {
      order.paymentInfo.status = 'cancelled';
    }
  }

  if (status === 'returned') {
    // The goods come back; money goes back once an admin confirms the refund.
    if (isPaid) order.paymentInfo.status = 'refund_pending';
    else order.paymentInfo.status = 'cancelled';
  }

  if (status === 'refunded') {
    if (isCod) {
      // The admin confirms the cash was given back; record the rest of the order as refunded.
      order.refundedAmount = Number(order.total) || 0;
      order.paymentInfo.status = 'refunded';
      await Payment.updateOne({ order: order._id }, { $set: { status: 'refunded' } }).catch(() => {});
    } else if (isPaid) {
      order.paymentInfo.status = await refundPayment(order);
    }
  }

  if (trackingNumber) order.trackingNumber = trackingNumber;

  order.statusHistory.push({
    status,
    note: note || `Order marked as ${label(status)}`,
    at: new Date(),
  });

  await order.save();

  // Creator commission reads the saved order, so it runs after the save.
  if (status === 'delivered') {
    confirmOrderCommission(order._id).catch((err) => console.warn('Commission confirmation notice:', err.message));
  } else if (['cancelled', 'returned', 'refunded'].includes(status)) {
    reverseOrderCommission(order._id, note || `Order marked as ${status}`).catch((err) =>
      console.warn('Commission reversal notice:', err.message)
    );
  }

  const shiprocketService = require('../shiprocket/shiprocket.service');
  if (status === 'cancelled' && order.shiprocket?.orderId && source !== 'shiprocket') {
    shiprocketService.cancelShiprocketOrder(order._id).catch((err) => {
      console.warn('Shiprocket cancellation notice:', err.message);
    });
  }
  if (
    source === 'admin'
    && ['confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery'].includes(status)
    && !order.shiprocket?.orderId
  ) {
    shiprocketService.createShiprocketOrder(order._id).catch((err) => {
      console.warn('Auto Shiprocket push on status change:', err.message);
    });
  }

  if (source !== 'system') {
    await Notification.create({
      user: order.user,
      type: 'order',
      title: `Order Status: ${label(status).toUpperCase()}`,
      message: `Your order #${order.orderNumber} is now ${label(status)}. ${note || ''}`.trim(),
    }).catch(() => {});

    const { trySendCustomerOrderEmail } = require('./order.service');
    trySendCustomerOrderEmail(order, 'status_update', {
      status,
      trackingNumber: trackingNumber || order.shiprocket?.awbCode || order.trackingNumber,
      trackingUrl: order.shiprocket?.trackingUrl || null,
    });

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
  }

  return { order, changed: true };
}

// Read a Shiprocket / courier status text as an order status (or null when it says nothing new).
function mapShiprocketStatus(text) {
  const s = String(text || '').toUpperCase();
  if (!s) return null;
  if (s.includes('RTO') || s.includes('RETURN')) return 'returned';
  if (s.includes('CANCEL')) return 'cancelled';
  if (s.includes('UNDELIVERED') || s.includes('NOT DELIVERED')) return null;
  if (s.includes('DELIVERED')) return 'delivered';
  if (s.includes('OUT FOR DELIVERY') || s.includes('OFD')) return 'out_for_delivery';
  if (s.includes('IN TRANSIT') || s.includes('SHIPPED') || s.includes('PICKED UP')) return 'shipped';
  return null;
}

module.exports = {
  STATUS_FLOW,
  changeOrderStatus,
  mapShiprocketStatus,
  releaseCouponUse,
};
