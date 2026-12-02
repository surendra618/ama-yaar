/**
 * Premium HTML Email Template Generator for AMA-YAAR Notifications
 */

const BRAND_NAME = 'AMA-YAAR';
// Cloudinary or live CDN URL for reliable image rendering across all email clients
const LOGO_URL = 'https://res.cloudinary.com/j32ielua/image/upload/v1730184000/logo_black.png'; 

function getBaseTemplate({ previewText = '', title = '', badge = 'ADMIN ALERT', badgeColor = '#4f46e5', contentHtml = '', actionBtn = null }) {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    body { margin: 0; padding: 0; background-color: #0b0f19; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; }
    .wrapper { width: 100%; table-layout: fixed; background-color: #0b0f19; padding: 40px 0; }
    .main-card { max-width: 580px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.3), 0 8px 10px -6px rgba(0, 0, 0, 0.3); }
    .header-bar { background: linear-gradient(135deg, #090d16 0%, #1e1b4b 100%); padding: 32px 36px; text-align: center; border-bottom: 2px solid #facc15; }
    .brand-logo-text { color: #ffffff; font-size: 26px; font-weight: 900; letter-spacing: 2px; text-transform: uppercase; margin: 0; }
    .brand-subtext { color: #facc15; font-size: 10px; font-weight: 800; letter-spacing: 3px; text-transform: uppercase; margin-top: 4px; }
    .content-body { padding: 36px 36px 28px; }
    .badge { display: inline-block; padding: 4px 12px; font-size: 11px; font-weight: 800; letter-spacing: 1px; text-transform: uppercase; border-radius: 9999px; background-color: ${badgeColor}15; color: ${badgeColor}; border: 1px solid ${badgeColor}30; margin-bottom: 16px; }
    .title { font-size: 20px; font-weight: 800; color: #0f172a; margin: 0 0 16px; line-height: 1.3; }
    .info-box { background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; margin: 20px 0; }
    .info-row { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px dashed #e2e8f0; font-size: 14px; }
    .info-row:last-child { border-bottom: none; }
    .info-label { color: #64748b; font-weight: 600; }
    .info-value { color: #0f172a; font-weight: 700; text-align: right; }
    .btn-action { display: inline-block; padding: 14px 28px; background-color: #090d16; color: #ffffff !important; text-decoration: none; border-radius: 10px; font-weight: 700; font-size: 13px; letter-spacing: 0.5px; text-transform: uppercase; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1); }
    .footer { text-align: center; padding: 24px 36px; background-color: #f8fafc; border-top: 1px solid #f1f5f9; font-size: 12px; color: #94a3b8; }
  </style>
</head>
<body>
  <div class="wrapper">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr>
        <td align="center">
          <div class="main-card">
            
            <!-- Brand Header with Logo / Wordmark -->
            <div class="header-bar">
              <table role="presentation" width="100%">
                <tr>
                  <td align="center">
                    <div style="display:inline-block;padding:8px 18px;background:rgba(255,255,255,0.06);border-radius:12px;border:1px solid rgba(255,255,255,0.1)">
                      <h1 class="brand-logo-text">AMA<span style="color:#facc15">·</span>YAAR</h1>
                      <div class="brand-subtext">STREETWEAR STUDIO</div>
                    </div>
                  </td>
                </tr>
              </table>
            </div>

            <!-- Body -->
            <div class="content-body">
              <div class="badge">${badge}</div>
              <h2 class="title">${title}</h2>
              
              ${contentHtml}

              ${actionBtn ? `
                <div style="margin-top: 28px; text-align: center;">
                  <a href="${actionBtn.url}" class="btn-action" style="background:${actionBtn.color || '#090d16'};color:#ffffff">
                    ${actionBtn.label} &rarr;
                  </a>
                </div>
              ` : ''}
            </div>

            <!-- Footer -->
            <div class="footer">
              <p style="margin: 0 0 6px 0; font-weight: 600; color: #64748b;">
                AMA-YAAR Automated Store Notification System
              </p>
              <p style="margin: 0;">
                You received this because your email is configured as an Administrator on 
                <a href="https://amayaar.in" style="color: #6366f1; text-decoration: none;">amayaar.in</a>
              </p>
            </div>

          </div>
        </td>
      </tr>
    </table>
  </div>
</body>
</html>
  `;
}

/**
 * Generate Template for New User Registration
 */
function newUserTemplate({ name, email, phone, role = 'Customer', source = 'Store Website', viewUrl = '#' }) {
  const contentHtml = `
    <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 16px;">
      A new customer account has just been registered on <strong>AMA-YAAR</strong>. Here are the account profile details:
    </p>

    <div class="info-box">
      <table role="presentation" width="100%" cellpadding="6" cellspacing="0" style="font-size:14px;">
        <tr style="border-bottom: 1px solid #edf2f7;">
          <td style="color:#64748b;font-weight:600;padding:8px 0;">Customer Name</td>
          <td align="right" style="color:#0f172a;font-weight:700;padding:8px 0;">${name || 'Anonymous User'}</td>
        </tr>
        <tr style="border-bottom: 1px solid #edf2f7;">
          <td style="color:#64748b;font-weight:600;padding:8px 0;">Email Address</td>
          <td align="right" style="color:#4f46e5;font-weight:700;padding:8px 0;">${email}</td>
        </tr>
        <tr style="border-bottom: 1px solid #edf2f7;">
          <td style="color:#64748b;font-weight:600;padding:8px 0;">Mobile Number</td>
          <td align="right" style="color:#0f172a;font-weight:700;padding:8px 0;">${phone || 'Not Provided'}</td>
        </tr>
        <tr style="border-bottom: 1px solid #edf2f7;">
          <td style="color:#64748b;font-weight:600;padding:8px 0;">Assigned Role</td>
          <td align="right" style="color:#059669;font-weight:700;padding:8px 0;">${role.toUpperCase()}</td>
        </tr>
        <tr>
          <td style="color:#64748b;font-weight:600;padding:8px 0;">Registration Date</td>
          <td align="right" style="color:#0f172a;font-weight:700;padding:8px 0;">${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}</td>
        </tr>
      </table>
    </div>

    <div style="background-color:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;padding:14px;font-size:13px;color:#1e40af;margin-top:16px;">
      💡 <strong>Pro Tip:</strong> You can manage customer orders, promote them to Admin, or review their activity directly from the admin dashboard.
    </div>
  `;

  return getBaseTemplate({
    previewText: `New customer registered: ${name} (${email})`,
    title: `🎉 New Customer Signed Up!`,
    badge: 'NEW REGISTRATION',
    badgeColor: '#4f46e5',
    contentHtml,
    actionBtn: {
      label: 'View in Admin Panel',
      url: viewUrl,
      color: '#4f46e5',
    },
  });
}

/**
 * Generate Template for New Order Placed
 */
function newOrderTemplate({ orderNumber, customerName, customerPhone, total, itemCount, paymentMethod, paymentStatus, address, viewUrl = '#' }) {
  const contentHtml = `
    <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 16px;">
      Ka-ching! A new customer order has been placed on <strong>AMA-YAAR</strong>.
    </p>

    <div class="info-box">
      <table role="presentation" width="100%" cellpadding="6" cellspacing="0" style="font-size:14px;">
        <tr style="border-bottom: 1px solid #edf2f7;">
          <td style="color:#64748b;font-weight:600;padding:8px 0;">Order Number</td>
          <td align="right" style="color:#059669;font-weight:800;font-size:15px;padding:8px 0;">#${orderNumber}</td>
        </tr>
        <tr style="border-bottom: 1px solid #edf2f7;">
          <td style="color:#64748b;font-weight:600;padding:8px 0;">Grand Total</td>
          <td align="right" style="color:#0f172a;font-weight:900;font-size:16px;padding:8px 0;">₹${Number(total).toLocaleString('en-IN')}</td>
        </tr>
        <tr style="border-bottom: 1px solid #edf2f7;">
          <td style="color:#64748b;font-weight:600;padding:8px 0;">Customer</td>
          <td align="right" style="color:#0f172a;font-weight:700;padding:8px 0;">${customerName} (${customerPhone || 'No Phone'})</td>
        </tr>
        <tr style="border-bottom: 1px solid #edf2f7;">
          <td style="color:#64748b;font-weight:600;padding:8px 0;">Total Items</td>
          <td align="right" style="color:#0f172a;font-weight:700;padding:8px 0;">${itemCount} Item(s)</td>
        </tr>
        <tr style="border-bottom: 1px solid #edf2f7;">
          <td style="color:#64748b;font-weight:600;padding:8px 0;">Payment</td>
          <td align="right" style="color:#0f172a;font-weight:700;padding:8px 0;">${paymentMethod} <span style="font-size:11px;padding:2px 6px;border-radius:4px;background:#e2e8f0">${paymentStatus?.toUpperCase()}</span></td>
        </tr>
        <tr>
          <td style="color:#64748b;font-weight:600;padding:8px 0;">Shipping To</td>
          <td align="right" style="color:#475569;font-size:12px;font-weight:600;max-width:260px;padding:8px 0;">${address || 'Address provided on checkout'}</td>
        </tr>
      </table>
    </div>
  `;

  return getBaseTemplate({
    previewText: `New order #${orderNumber} received for ₹${total}`,
    title: `🛍️ New Order Received: ₹${Number(total).toLocaleString('en-IN')}`,
    badge: 'NEW ORDER',
    badgeColor: '#059669',
    contentHtml,
    actionBtn: {
      label: 'Fulfill & View Order',
      url: viewUrl,
      color: '#059669',
    },
  });
}

function emailOtpTemplate({ otp, email }) {
  const contentHtml = `
    <p style="color:#475569;font-size:14px;line-height:1.6;margin-top:0">
      You are signing in to your <strong>AMA-YAAR</strong> account with ${email}. Use the one-time verification code below to complete your login.
    </p>

    <div style="text-align:center;margin:32px 0 24px">
      <div style="display:inline-block;letter-spacing:8px;font-size:36px;font-weight:900;color:#090d16;background:#f8fafc;padding:16px 28px;border-radius:12px;border:2px dashed #090d16">
        ${otp}
      </div>
    </div>

    <p style="color:#64748b;font-size:12px;text-align:center;margin:0 0 16px">
      ⏱️ This code will expire in <strong>10 minutes</strong>. Do not share this code with anyone.
    </p>
    <p style="color:#94a3b8;font-size:11px;text-align:center;margin:0">
      If you did not request this code, you can safely ignore this email.
    </p>
  `;

  return getBaseTemplate({
    previewText: `Your AMA-YAAR Verification Code is ${otp}`,
    title: '🔐 Your One-Time Sign-In Code',
    badge: 'VERIFICATION CODE',
    badgeColor: '#f59e0b',
    contentHtml,
  });
}

/**
 * Generate Welcome Email Template for Customers
 */
function customerWelcomeTemplate({ name, email, storeUrl = 'https://amayaar.in' }) {
  const contentHtml = `
    <p style="color: #475569; font-size: 15px; line-height: 1.6; margin: 0 0 16px;">
      Hey <strong>${name || 'Streetwear Enthusiast'}</strong>,
    </p>
    <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 20px;">
      Welcome to the <strong>AMA-YAAR</strong> collective! You've just stepped into India's destination for oversized streetwear, heavyweight terry cottons, and high-density puff graphics designed to make a statement.
    </p>

    <!-- Welcome Perk Banner -->
    <div style="background: linear-gradient(135deg, #1e1b4b 0%, #090d16 100%); border-radius: 12px; padding: 20px; text-align: center; margin: 24px 0; border: 1px solid #facc15;">
      <div style="color: #facc15; font-size: 11px; font-weight: 800; letter-spacing: 2px; text-transform: uppercase;">SPECIAL WELCOME GIFT</div>
      <div style="color: #ffffff; font-size: 24px; font-weight: 900; letter-spacing: 4px; margin: 8px 0; font-family: monospace;">WELCOME10</div>
      <div style="color: #cbd5e1; font-size: 12px;">Get 10% OFF on your very first order at checkout!</div>
    </div>

    <div class="info-box">
      <div style="font-weight: 800; font-size: 13px; color: #0f172a; margin-bottom: 12px; text-transform: uppercase; letter-spacing: 0.5px;">Why You'll Love AMA-YAAR:</div>
      <table role="presentation" width="100%" cellpadding="4" cellspacing="0" style="font-size: 13px; color: #475569;">
        <tr>
          <td style="padding: 6px 0;">⚡ <strong>380 GSM Heavyweight Terry</strong>: Built to drape perfectly and last forever.</td>
        </tr>
        <tr>
          <td style="padding: 6px 0;">📦 <strong>Fast Express Shipping</strong>: Track real-time delivery via SMS & Email.</td>
        </tr>
        <tr>
          <td style="padding: 6px 0;">🔄 <strong>Hassle-Free 7-Day Doorstep Exchange</strong>: Sizing swaps right at your door.</td>
        </tr>
      </table>
    </div>
  `;

  return getBaseTemplate({
    previewText: `Welcome to AMA-YAAR! Use code WELCOME10 for 10% OFF your first order`,
    title: `🔥 Welcome to the Crew, ${name || 'Fam'}!`,
    badge: 'WELCOME TO AMA-YAAR',
    badgeColor: '#facc15',
    contentHtml,
    actionBtn: {
      label: 'Explore Fresh Drops',
      url: storeUrl,
      color: '#090d16',
    },
  });
}

/**
 * Generate Order Confirmation Email Template for Customers
 */
function customerOrderConfirmationTemplate({ order, storeUrl = 'https://amayaar.in' }) {
  const items = order.items || [];
  const itemsHtml = items.map((it) => {
    const itemTitle = it.product?.title || it.title || 'Streetwear Item';
    const itemPrice = Number(it.price || 0);
    const itemQty = Number(it.quantity || 1);
    return `
      <tr style="border-bottom: 1px solid #f1f5f9;">
        <td style="padding: 10px 0;">
          <div style="font-weight: 700; color: #0f172a; font-size: 13px;">${itemTitle}</div>
          <div style="font-size: 11px; color: #64748b;">Size: ${it.size || 'Free'} | Qty: ${itemQty}</div>
        </td>
        <td align="right" style="padding: 10px 0; font-weight: 700; color: #0f172a; font-size: 13px;">
          ₹${(itemPrice * itemQty).toLocaleString('en-IN')}
        </td>
      </tr>
    `;
  }).join('');

  const customerName = order.shippingAddress?.fullName || 'Customer';
  const orderNum = order.orderNumber || String(order._id || '').slice(-6).toUpperCase();
  const grandTotal = Number(order.totalAmount || order.total || 0);

  const contentHtml = `
    <p style="color: #475569; font-size: 15px; line-height: 1.6; margin: 0 0 16px;">
      Hey <strong>${customerName}</strong>,
    </p>
    <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 20px;">
      Thank you for shopping with <strong>AMA-YAAR</strong>! We have received your order <strong>#${orderNum}</strong>. This email is your receipt. You can also download a copy anytime from My Orders.
    </p>

    <!-- Order Items Box -->
    <div class="info-box">
      <div style="display:flex;justify-content:space-between;border-bottom:2px solid #e2e8f0;padding-bottom:8px;margin-bottom:8px;">
        <span style="font-size:12px;font-weight:800;text-transform:uppercase;color:#64748b;">Order #${orderNum}</span>
        <span style="font-size:12px;font-weight:800;color:#059669;">${(order.paymentStatus || order.paymentInfo?.status || 'CONFIRMED').toUpperCase()}</span>
      </div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${itemsHtml}
        <tr>
          <td style="padding-top: 12px; font-weight: 800; font-size: 14px; color: #0f172a;">Total Amount</td>
          <td align="right" style="padding-top: 12px; font-weight: 900; font-size: 16px; color: #059669;">
            ₹${grandTotal.toLocaleString('en-IN')}
          </td>
        </tr>
      </table>
    </div>

    <!-- Delivery Address Info -->
    <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin: 16px 0; font-size: 13px; color: #475569;">
      <strong style="color: #0f172a; display: block; margin-bottom: 4px;">Shipping Address:</strong>
      ${order.shippingAddress?.addressLine1 || order.shippingAddress?.line1 || order.shippingAddress?.address || ''}, 
      ${order.shippingAddress?.city || ''}, ${order.shippingAddress?.state || ''} - ${order.shippingAddress?.pincode || order.shippingAddress?.postalCode || ''}<br/>
      Phone: ${order.shippingAddress?.phone || 'On file'}
    </div>
  `;

  return getBaseTemplate({
    previewText: `Order #${orderNum} confirmed! Total ₹${grandTotal.toLocaleString('en-IN')}`,
    title: `🛍️ Order Confirmed! #${orderNum}`,
    badge: 'ORDER CONFIRMED',
    badgeColor: '#059669',
    contentHtml,
    actionBtn: {
      label: 'Track Order Status',
      url: `${storeUrl}/orders`,
      color: '#059669',
    },
  });
}

/**
 * Generate Order Status Update Email Template for Customers
 */
function customerOrderStatusTemplate({ order, status, trackingNumber, trackingUrl, storeUrl = 'https://amayaar.in' }) {
  const statusDisplay = {
    shipped: { title: '🚚 Your Order is On Its Way!', badge: 'DISPATCHED', color: '#2563eb', desc: 'Your package has been dispatched by our courier partner and is on the move to your address.' },
    delivered: { title: '📦 Package Delivered! Enjoy Your Fit', badge: 'DELIVERED', color: '#059669', desc: 'Your AMA-YAAR package has been delivered. We hope you love the fit and premium quality!' },
    cancelled: { title: '❌ Order Cancellation Notice', badge: 'CANCELLED', color: '#e11d48', desc: 'Your order has been cancelled. Any pre-paid amount will be refunded to your original payment source within 3-5 business days.' },
  }[status] || { title: `Order Status Update: ${status}`, badge: String(status).toUpperCase(), color: '#4f46e5', desc: `Your order status has been updated to ${status}.` };

  const customerName = order.shippingAddress?.fullName || 'Customer';
  const orderNum = order.orderNumber || String(order._id || '').slice(-6).toUpperCase();

  const contentHtml = `
    <p style="color: #475569; font-size: 15px; line-height: 1.6; margin: 0 0 16px;">
      Hey <strong>${customerName}</strong>,
    </p>
    <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 20px;">
      ${statusDisplay.desc}
    </p>

    <div class="info-box">
      <table role="presentation" width="100%" cellpadding="6" cellspacing="0" style="font-size: 14px;">
        <tr style="border-bottom: 1px solid #edf2f7;">
          <td style="color:#64748b;font-weight:600;padding:8px 0;">Order Number</td>
          <td align="right" style="color:#0f172a;font-weight:800;padding:8px 0;">#${orderNum}</td>
        </tr>
        <tr style="border-bottom: 1px solid #edf2f7;">
          <td style="color:#64748b;font-weight:600;padding:8px 0;">Current Status</td>
          <td align="right" style="color:${statusDisplay.color};font-weight:800;padding:8px 0;">${String(status).toUpperCase()}</td>
        </tr>
        ${trackingNumber ? `
        <tr>
          <td style="color:#64748b;font-weight:600;padding:8px 0;">Tracking / AWB</td>
          <td align="right" style="color:#0f172a;font-weight:700;padding:8px 0;">${trackingNumber}</td>
        </tr>
        ` : ''}
      </table>
    </div>
  `;

  return getBaseTemplate({
    previewText: `Order #${orderNum} status: ${status}`,
    title: statusDisplay.title,
    badge: statusDisplay.badge,
    badgeColor: statusDisplay.color,
    contentHtml,
    actionBtn: {
      label: trackingUrl ? 'Track Courier Live' : 'View Order',
      url: trackingUrl || `${storeUrl}/orders`,
      color: statusDisplay.color,
    },
  });
}

/**
 * Generate Broadcast / Announcement Email Template for Admin Campaigns
 */
function broadcastEmailTemplate({ title, message, badge = 'COMMUNITY DROP', actionBtn = null }) {
  const formattedMessage = (message || '')
    .split('\n\n')
    .map((p) => `<p style="color: #475569; font-size: 14px; line-height: 1.7; margin: 0 0 16px;">${p.replace(/\n/g, '<br/>')}</p>`)
    .join('');

  return getBaseTemplate({
    previewText: title,
    title: title,
    badge: badge,
    badgeColor: '#facc15',
    contentHtml: formattedMessage,
    actionBtn,
  });
}

/**
 * Generate Test Email Template to verify SMTP
 */
function testEmailTemplate({ toEmail, senderEmail }) {
  const contentHtml = `
    <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 16px;">
      This is a test notification dispatched from the <strong>AMA-YAAR Admin Control Panel</strong>.
    </p>
    <div class="info-box">
      <table role="presentation" width="100%" cellpadding="6" cellspacing="0" style="font-size: 14px;">
        <tr style="border-bottom: 1px solid #edf2f7;">
          <td style="color:#64748b;font-weight:600;padding:8px 0;">SMTP Status</td>
          <td align="right" style="color:#059669;font-weight:800;padding:8px 0;">ONLINE &amp; ACTIVE</td>
        </tr>
        <tr style="border-bottom: 1px solid #edf2f7;">
          <td style="color:#64748b;font-weight:600;padding:8px 0;">Dispatched To</td>
          <td align="right" style="color:#0f172a;font-weight:700;padding:8px 0;">${toEmail}</td>
        </tr>
        <tr>
          <td style="color:#64748b;font-weight:600;padding:8px 0;">Sender Account</td>
          <td align="right" style="color:#4f46e5;font-weight:700;padding:8px 0;">${senderEmail || 'Default Store SMTP'}</td>
        </tr>
      </table>
    </div>
    <p style="color: #059669; font-size: 13px; font-weight: 700; text-align: center; margin-top: 16px;">
      ✅ Your email notification pipeline is operational and ready for live order & customer updates.
    </p>
  `;

  return getBaseTemplate({
    previewText: 'AMA-YAAR Email System Test: All Systems Operational',
    title: '🚀 Email System Test Succeeded',
    badge: 'SYSTEM TEST',
    badgeColor: '#059669',
    contentHtml,
  });
}

/**
 * Generate Template for Low / Out of Stock Alert
 */
function lowStockTemplate({ productName, variantSize, stock, threshold, viewUrl = '#' }) {
  const qty = Number(stock);
  const isOut = qty <= 0;
  const sizeLabel = variantSize ? `Size ${variantSize}` : 'All sizes';
  const contentHtml = `
    <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 16px;">
      Inventory for <strong>${productName}</strong> has reached the low-stock threshold set in admin settings.
    </p>

    <div class="info-box">
      <table role="presentation" width="100%" cellpadding="6" cellspacing="0" style="font-size:14px;">
        <tr style="border-bottom: 1px solid #edf2f7;">
          <td style="color:#64748b;font-weight:600;padding:8px 0;">Product</td>
          <td align="right" style="color:#0f172a;font-weight:800;padding:8px 0;">${productName}</td>
        </tr>
        <tr style="border-bottom: 1px solid #edf2f7;">
          <td style="color:#64748b;font-weight:600;padding:8px 0;">Variant</td>
          <td align="right" style="color:#0f172a;font-weight:700;padding:8px 0;">${sizeLabel}</td>
        </tr>
        <tr style="border-bottom: 1px solid #edf2f7;">
          <td style="color:#64748b;font-weight:600;padding:8px 0;">Remaining</td>
          <td align="right" style="color:${isOut ? '#e11d48' : '#d97706'};font-weight:900;font-size:16px;padding:8px 0;">${Math.max(0, qty)} units</td>
        </tr>
        <tr>
          <td style="color:#64748b;font-weight:600;padding:8px 0;">Alert threshold</td>
          <td align="right" style="color:#0f172a;font-weight:700;padding:8px 0;">${threshold} units or below</td>
        </tr>
      </table>
    </div>
  `;

  return getBaseTemplate({
    previewText: isOut ? `${productName} is out of stock` : `${productName} is low on stock`,
    title: isOut ? 'A product is out of stock' : 'A product is low on stock',
    badge: isOut ? 'OUT OF STOCK' : 'LOW STOCK',
    badgeColor: isOut ? '#e11d48' : '#d97706',
    contentHtml,
    actionBtn: {
      label: 'Restock in Admin',
      url: viewUrl,
      color: isOut ? '#e11d48' : '#d97706',
    },
  });
}

module.exports = {
  getBaseTemplate,
  newUserTemplate,
  newOrderTemplate,
  lowStockTemplate,
  emailOtpTemplate,
  customerWelcomeTemplate,
  customerOrderConfirmationTemplate,
  customerOrderStatusTemplate,
  broadcastEmailTemplate,
  testEmailTemplate,
};

