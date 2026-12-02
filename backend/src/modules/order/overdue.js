const CLOSED_STATUSES = ['delivered', 'cancelled', 'returned', 'refunded'];

function describeOverdue(order) {
  const due = order?.estimatedDeliveryDate ? new Date(order.estimatedDeliveryDate) : null;
  const stillOpen = order?.status && !CLOSED_STATUSES.includes(order.status);
  const overdue = Boolean(
    stillOpen && due && !Number.isNaN(due.getTime()) && due.getTime() < Date.now()
  );
  const overdueDays = overdue
    ? Math.max(1, Math.floor((Date.now() - due.getTime()) / 86400000))
    : 0;
  return { overdue, overdueDays };
}

function withOverdue(order) {
  const doc = order?.toObject ? order.toObject() : { ...(order || {}) };
  return { ...doc, ...describeOverdue(doc) };
}

function overdueQuery(now = new Date()) {
  return {
    status: { $nin: CLOSED_STATUSES },
    estimatedDeliveryDate: { $lt: now },
  };
}

module.exports = {
  CLOSED_STATUSES,
  describeOverdue,
  withOverdue,
  overdueQuery,
};
