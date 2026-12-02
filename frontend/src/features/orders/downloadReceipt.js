function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function money(value) {
  return `₹${Number(value || 0).toLocaleString('en-IN')}`;
}

export function isCustomerEmail(email) {
  if (!email || typeof email !== 'string' || !email.includes('@')) return false;
  const value = email.trim().toLowerCase();
  return !value.includes('@guest.') && !value.includes('@mobile.');
}

export function buildReceiptHtml(order) {
  const number = order.orderNumber || String(order._id || 'order').slice(-6).toUpperCase();
  const placed = order.createdAt
    ? new Date(order.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
    : '';
  const address = order.shippingAddress || {};
  const rows = (order.items || [])
    .map((item) => {
      const qty = Number(item.quantity || 1);
      const price = Number(item.price || 0);
      const size = item.variant?.size || item.size || '';
      const color = item.variant?.color || item.color || '';
      const meta = [size && `Size ${size}`, color].filter(Boolean).join(' · ');
      return `<tr>
        <td>${escapeHtml(item.name || 'Item')}${meta ? `<div class="meta">${escapeHtml(meta)}</div>` : ''}</td>
        <td>${qty}</td>
        <td>${money(price)}</td>
        <td>${money(price * qty)}</td>
      </tr>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>AMA YAAR Receipt #${escapeHtml(number)}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #111; margin: 32px; }
    h1 { font-size: 22px; letter-spacing: 0.08em; margin: 0; }
    .muted { color: #666; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; margin-top: 18px; }
    th, td { text-align: left; padding: 8px 0; border-bottom: 1px solid #eee; font-size: 13px; }
    th { font-size: 11px; text-transform: uppercase; color: #666; }
    td:last-child, th:last-child { text-align: right; }
    .meta { color: #666; font-size: 11px; margin-top: 2px; }
    .totals { margin-top: 16px; width: 240px; margin-left: auto; }
    .totals div { display: flex; justify-content: space-between; font-size: 13px; padding: 4px 0; }
    .grand { font-weight: 800; font-size: 16px; border-top: 2px solid #111; margin-top: 6px; padding-top: 8px; }
  </style>
</head>
<body>
  <h1>AMA YAAR</h1>
  <p class="muted">Order receipt</p>
  <p><strong>Order #${escapeHtml(number)}</strong><br /><span class="muted">${escapeHtml(placed)}</span></p>
  <p>
    <strong>${escapeHtml(address.fullName || 'Customer')}</strong><br />
    ${escapeHtml([address.line1, address.line2, address.city, address.state, address.pincode].filter(Boolean).join(', '))}<br />
    <span class="muted">${escapeHtml(address.phone || '')}</span>
  </p>
  <table>
    <thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Amount</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="totals">
    <div><span>Subtotal</span><span>${money(order.subtotal)}</span></div>
    ${Number(order.couponDiscount) > 0 ? `<div><span>Coupon</span><span>-${money(order.couponDiscount)}</span></div>` : ''}
    <div><span>Delivery</span><span>${Number(order.deliveryCharge) === 0 ? 'FREE' : money(order.deliveryCharge)}</span></div>
    <div><span>${order.gstLabel || 'GST'}</span><span>${money(order.tax)}</span></div>
    ${Number(order.cgst) > 0 ? `<div><span>CGST</span><span>${money(order.cgst)}</span></div><div><span>SGST</span><span>${money(order.sgst)}</span></div>` : ''}
    ${Number(order.igst) > 0 ? `<div><span>IGST</span><span>${money(order.igst)}</span></div>` : ''}
    <div class="grand"><span>Total</span><span>${money(order.total)}</span></div>
  </div>
  <p class="muted">Payment: ${escapeHtml(order.paymentInfo?.method || order.paymentInfo?.provider || 'Paid')} · ${escapeHtml(order.paymentInfo?.status || '')}</p>
</body>
</html>`;
}

export function downloadOrderReceipt(order) {
  const html = buildReceiptHtml(order);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const number = order.orderNumber || String(order._id || 'order').slice(-6).toUpperCase();
  link.href = url;
  link.download = `AMA-YAAR-Receipt-${number}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
