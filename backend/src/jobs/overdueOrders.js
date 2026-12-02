const Order = require('../modules/order/order.model');
const Setting = require('../modules/setting/setting.model');
const { notifyAdmins } = require('../modules/notification/adminNotifier');
const { overdueQuery, describeOverdue } = require('../modules/order/overdue');
const env = require('../config/env');

function todayInIndia() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function sendDailyOverdueDigest() {
  const today = todayInIndia();
  const settings = await Setting.findOne({ key: 'delivery' }).select('lastOverdueEmailOn').lean();
  if (settings?.lastOverdueEmailOn === today) return;

  const filter = overdueQuery();
  const total = await Order.countDocuments(filter);
  if (!total) return;

  const orders = await Order.find(filter)
    .populate('user', 'name email')
    .sort({ estimatedDeliveryDate: 1 })
    .limit(30)
    .lean();

  const adminOrdersUrl = `${String(env.adminUrl || 'http://localhost:5174').replace(/\/$/, '')}/admin/orders`;
  const rows = orders
    .map((order) => {
      const { overdueDays } = describeOverdue(order);
      const name = order.user?.name || order.shippingAddress?.fullName || 'Customer';
      const due = order.estimatedDeliveryDate
        ? new Date(order.estimatedDeliveryDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
        : '—';
      return `<tr>
        <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(order.orderNumber || order._id)}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(name)}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(String(order.status || '').replace(/_/g, ' '))}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">${due}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">${overdueDays}d</td>
        <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">₹${Number(order.total || 0).toLocaleString('en-IN')}</td>
      </tr>`;
    })
    .join('');

  const extra = total > orders.length ? `<p>${total - orders.length} more overdue order${total - orders.length === 1 ? '' : 's'} are in the admin list.</p>` : '';

  await notifyAdmins({
    event: 'overdueOrders',
    subject: `${total} overdue order${total === 1 ? '' : 's'} still not delivered`,
    text: `${total} order${total === 1 ? '' : 's'} passed the delivery date and ${total === 1 ? 'is' : 'are'} still not delivered. Open the admin orders list.`,
    html: `
      <div style="font-family:sans-serif;padding:16px;color:#0f172a;">
        <h2 style="margin:0 0 8px;">Overdue orders</h2>
        <p>${total} order${total === 1 ? '' : 's'} passed the expected delivery date and ${total === 1 ? 'is' : 'are'} still not delivered.</p>
        <table style="border-collapse:collapse;width:100%;font-size:13px;">
          <thead>
            <tr style="text-align:left;color:#64748b;">
              <th style="padding:6px 8px;">Order</th>
              <th style="padding:6px 8px;">Customer</th>
              <th style="padding:6px 8px;">Status</th>
              <th style="padding:6px 8px;">Due</th>
              <th style="padding:6px 8px;">Late</th>
              <th style="padding:6px 8px;">Total</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        ${extra}
        <p style="margin-top:16px;"><a href="${adminOrdersUrl}" style="display:inline-block;padding:10px 16px;background:#e11d48;color:#fff;text-decoration:none;border-radius:6px;font-weight:700;">Open overdue orders</a></p>
      </div>
    `,
  });

  await Setting.updateOne(
    { key: 'delivery' },
    { $set: { lastOverdueEmailOn: today } },
    { upsert: true }
  );
}

function startOverdueEmailJob() {
  const run = () => {
    sendDailyOverdueDigest().catch((err) => {
      console.error('[overdue] Daily email failed:', err.message);
    });
  };
  setTimeout(run, 20000);
  setInterval(run, 60 * 60 * 1000);
}

module.exports = { sendDailyOverdueDigest, startOverdueEmailJob };
