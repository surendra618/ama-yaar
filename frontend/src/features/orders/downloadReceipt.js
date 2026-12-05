import { orderTaxSplit } from '../../utils/gst';
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const LEFT = 48;
const RIGHT = PAGE_W - 48;

function pdfText(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[^\x20-\x7E]/g, '');
}

function money(value) {
  const amount = Math.round(Number(value) || 0);
  return `Rs. ${amount.toLocaleString('en-IN')}`;
}

function rateLabel(name, rate) {
  const n = Number(rate);
  if (!Number.isFinite(n)) return name;
  const shown = Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
  return `${name} @ ${shown}%`;
}

function buildPdf(pages) {
  const objects = [];
  const add = (body) => {
    objects.push(body);
    return objects.length;
  };
  const encoder = new TextEncoder();

  const fontRegular = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const fontBold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
  const contentIds = pages.map((pageOps) => {
    const stream = pageOps.join('\n');
    return add(`<< /Length ${encoder.encode(stream).length} >>\nstream\n${stream}\nendstream`);
  });

  const pagesIndex = objects.length + pages.length + 1;
  const pageObjectIds = pages.map((_, index) => add(
    `<< /Type /Page /Parent ${pagesIndex} 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Contents ${contentIds[index]} 0 R /Resources << /Font << /F1 ${fontRegular} 0 R /F2 ${fontBold} 0 R >> >> >>`
  ));
  const pagesId = add(`<< /Type /Pages /Count ${pageObjectIds.length} /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(' ')}] >>`);
  if (pagesId !== pagesIndex) {
    throw new Error('Receipt PDF page tree is invalid');
  }
  const catalogId = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((body, index) => {
    offsets.push(encoder.encode(pdf).length);
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = encoder.encode(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  offsets.slice(1).forEach((offset) => {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return encoder.encode(pdf);
}

export function buildReceiptPdfBytes(order = {}) {
  const pages = [];
  let ops = [];
  let y = PAGE_H - 52;

  const startPage = () => {
    ops = [];
    pages.push(ops);
    y = PAGE_H - 52;
  };
  startPage();

  const ensure = (height) => {
    if (y - height < 48) startPage();
  };
  const drawText = (text, x, size, font) => {
    ops.push(`BT /${font} ${size} Tf 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${pdfText(text)}) Tj ET`);
  };
  const widthOf = (text, size) => pdfText(text).length * size * 0.5;
  const line = (text, size = 11, font = 'F1') => {
    ensure(size + 8);
    drawText(text, LEFT, size, font);
    y -= size + 5;
  };
  const pair = (label, value, size = 11, font = 'F1') => {
    ensure(size + 8);
    const shown = String(value);
    drawText(label, LEFT, size, font);
    drawText(shown, RIGHT - widthOf(shown, size), size, font);
    y -= size + 5;
  };
  const rule = () => {
    ensure(10);
    ops.push(`0.6 w 0.82 0.82 0.82 RG ${LEFT} ${y.toFixed(2)} m ${RIGHT} ${y.toFixed(2)} l S 0 0 0 RG`);
    y -= 12;
  };

  const number = order.orderNumber || String(order._id || 'order').slice(-6).toUpperCase();
  const placed = order.createdAt
    ? new Date(order.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
    : '';
  const address = order.shippingAddress || {};

  line('AMA YAAR', 20, 'F2');
  line('ORDER RECEIPT', 9, 'F1');
  if (order.gstLegalName) line(order.gstLegalName, 10, 'F1');
  if (order.gstin) line(`GSTIN ${order.gstin}`, 10, 'F1');
  y -= 8;
  pair('Receipt', `#${number}`, 12, 'F2');
  if (placed) pair('Date', placed, 10, 'F1');
  y -= 8;
  line('Billed to', 10, 'F2');
  line(address.fullName || 'Customer', 11, 'F1');
  const addressLine = [address.line1, address.line2, address.city, address.state, address.pincode].filter(Boolean).join(', ');
  if (addressLine) line(addressLine.slice(0, 90), 10, 'F1');
  if (address.phone) line(address.phone, 10, 'F1');
  y -= 10;
  rule();
  ensure(16);
  const showGst = (order.items || []).some((item) => item.gstRate !== undefined && item.gstRate !== null);
  drawText('Item', LEFT, 9, 'F2');
  if (showGst) {
    drawText('HSN', 240, 9, 'F2');
    drawText('GST', 290, 9, 'F2');
  }
  drawText('Qty', 330, 9, 'F2');
  drawText('Price', 390, 9, 'F2');
  drawText('Amount', RIGHT - widthOf('Amount', 9), 9, 'F2');
  y -= 16;

  (order.items || []).forEach((item) => {
    const qty = Number(item.quantity || 1);
    const price = Number(item.price || 0);
    const size = item.variant?.size || item.size || '';
    const color = item.variant?.color || item.color || '';
    const meta = [size && `Size ${size}`, color].filter(Boolean).join(' / ');
    const name = String(item.name || 'Item').slice(0, showGst ? 30 : 42);
    ensure(meta || showGst ? 28 : 16);
    drawText(name, LEFT, 10, 'F1');
    if (showGst) {
      drawText(String(item.hsnCode || '-').slice(0, 8), 240, 9, 'F1');
      drawText(`${Number(item.gstRate) || 0}%`, 290, 9, 'F1');
    }
    drawText(String(qty), 330, 10, 'F1');
    drawText(money(price), 390, 10, 'F1');
    const amount = money(price * qty);
    drawText(amount, RIGHT - widthOf(amount, 10), 10, 'F1');
    y -= 14;
    const details = [
      meta,
      showGst && Number(item.taxableValue) > 0 && `Taxable ${money(item.taxableValue)} + GST ${money(item.taxAmount || 0)}`,
    ].filter(Boolean).join('   ');
    if (details) {
      drawText(details.slice(0, 80), LEFT, 8, 'F1');
      y -= 12;
    }
  });

  y -= 6;
  rule();
  // The lines above the total add up to it; GST already inside the prices is listed after.
  const { added, included } = orderTaxSplit(order);
  pair('Subtotal', money(order.subtotal));
  if (Number(order.couponDiscount) > 0) pair('Coupon', `-${money(order.couponDiscount)}`);
  pair('Delivery', Number(order.deliveryCharge) === 0 ? 'FREE' : money(order.deliveryCharge));
  if (Number(order.platformFee) > 0) pair(order.platformFeeLabel || 'Platform fee', money(order.platformFee));
  const gstParts = () => {
    if (Number(order.cgst) > 0) pair(`  ${rateLabel('CGST', order.cgstRate)}`, money(order.cgst), 9, 'F1');
    if (Number(order.sgst) > 0) pair(`  ${rateLabel('SGST', order.sgstRate)}`, money(order.sgst), 9, 'F1');
    if (Number(order.igst) > 0) pair(`  ${rateLabel('IGST', order.igstRate)}`, money(order.igst), 9, 'F1');
  };
  if (added > 0) {
    pair(included > 0 ? 'GST added' : (order.gstLabel || 'GST'), money(added));
    if (included === 0) gstParts();
  }
  y -= 4;
  rule();
  pair('Total', money(order.total), 13, 'F2');
  if (included > 0) {
    pair(`Includes GST of`, money(included), 9, 'F1');
    if (added === 0) gstParts();
  }
  if (Number(order.goodsValueExGst) > 0) pair('Taxable value of goods', money(order.goodsValueExGst), 9, 'F1');
  if (Number(order.refundedAmount) > 0) pair('Refunded', `-${money(order.refundedAmount)}`, 10, 'F1');
  y -= 8;
  const payment = [order.paymentInfo?.method || order.paymentInfo?.provider, order.paymentInfo?.status].filter(Boolean).join(' / ');
  if (payment) line(`Payment: ${payment}`, 9, 'F1');
  line('This is a computer-generated receipt.', 8, 'F1');

  return buildPdf(pages);
}

export function isCustomerEmail(email) {
  if (!email || typeof email !== 'string' || !email.includes('@')) return false;
  const value = email.trim().toLowerCase();
  return !value.includes('@guest.') && !value.includes('@mobile.');
}

export function downloadOrderReceipt(order) {
  const bytes = buildReceiptPdfBytes(order);
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const number = order.orderNumber || String(order._id || 'order').slice(-6).toUpperCase();
  link.href = url;
  link.download = `AMA-YAAR-Receipt-${number}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
