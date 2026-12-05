// What counts as a sale in revenue figures: COD orders and paid online orders that were not
// cancelled, returned or refunded. Unpaid online checkouts never count.
const NOT_SALE_STATUSES = ['cancelled', 'returned', 'refunded', 'pending'];

const SALE_MATCH = {
  status: { $nin: NOT_SALE_STATUSES },
  $or: [
    { 'paymentInfo.provider': 'cod' },
    { 'paymentInfo.status': { $in: ['paid', 'refund_pending'] } },
  ],
};

// The same rule as an aggregation expression (for $cond inside a $group).
const IS_SALE = {
  $and: [
    { $not: [{ $in: ['$status', NOT_SALE_STATUSES] }] },
    {
      $or: [
        { $eq: ['$paymentInfo.provider', 'cod'] },
        { $in: ['$paymentInfo.status', ['paid', 'refund_pending']] },
      ],
    },
  ],
};

// Revenue of one order: what the customer paid minus anything already refunded (e.g. item returns).
const NET_REVENUE = { $subtract: ['$total', { $ifNull: ['$refundedAmount', 0] }] };

module.exports = { SALE_MATCH, IS_SALE, NET_REVENUE };
