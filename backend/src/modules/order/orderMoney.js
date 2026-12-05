// Money helpers for an order: what a line cost the customer, and what can still be refunded.

const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;

// What the customer paid for one line (goods only: after its share of the coupon, with its GST).
// Newer orders store it; older ones are worked out from the order totals.
function itemPaidAmount(order, item) {
  if (!order || !item) return 0;
  if (Number(item.netPaid) > 0) return round2(item.netPaid);
  const gross = (Number(item.price) || 0) * (Number(item.quantity) || 0);
  const subtotal = Number(order.subtotal) || 0;
  const share = subtotal > 0 ? gross / subtotal : 0;
  let paid = gross - (Number(order.couponDiscount) || 0) * share;
  if (!order.gstInclusive) paid += (Number(order.goodsTax ?? order.tax) || 0) * share;
  return round2(Math.max(0, paid));
}

// How much of the order's payment has not been given back yet.
function refundableRemaining(order) {
  return round2(Math.max(0, (Number(order?.total) || 0) - (Number(order?.refundedAmount) || 0)));
}

module.exports = { itemPaidAmount, refundableRemaining, round2 };
