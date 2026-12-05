const Order = require('../modules/order/order.model');
const { changeOrderStatus } = require('../modules/order/orderStatus');
const { checkGatewayPayment } = require('../modules/payment/payment.service');

const RUN_EVERY_MS = 5 * 60 * 1000;
// How long a customer has to finish paying before the order is closed and its stock freed.
const PAY_WITHIN_MS = 30 * 60 * 1000;
// A payment Razorpay still shows as in progress is given up on after this long.
const GIVE_UP_AFTER_MS = 24 * 60 * 60 * 1000;

// Online orders still waiting for payment: confirm the ones Razorpay says were paid
// (the customer may have closed the tab), and close the rest so their stock comes back.
async function settlePendingPayments() {
  const now = Date.now();
  const orders = await Order.find({
    status: 'pending',
    'paymentInfo.provider': { $ne: 'cod' },
    'paymentInfo.status': 'pending',
    createdAt: { $lt: new Date(now - PAY_WITHIN_MS) },
  }).sort({ createdAt: 1 }).limit(100);

  for (const order of orders) {
    try {
      const state = await checkGatewayPayment(order);
      if (state === 'paid') continue;
      if (state === 'processing' && now - new Date(order.createdAt).getTime() < GIVE_UP_AFTER_MS) continue;
      await changeOrderStatus(order, 'cancelled', {
        note: 'Payment was not completed, so the order was closed',
        source: 'system',
      });
    } catch (err) {
      console.error(`[pendingPayments] Order ${order.orderNumber}:`, err.message);
    }
  }
}

function startPendingPaymentJob() {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await settlePendingPayments();
    } catch (err) {
      console.error('[pendingPayments] Run failed:', err.message);
    } finally {
      running = false;
    }
  };
  setTimeout(run, 90 * 1000).unref?.();
  setInterval(run, RUN_EVERY_MS).unref?.();
}

module.exports = { startPendingPaymentJob, settlePendingPayments };
