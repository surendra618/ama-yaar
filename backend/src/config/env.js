const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
const rawClientUrl = (process.env.CLIENT_URL || '').trim().replace(/\/+$/, '');
const isLocalUrl = (url) => !url || /localhost|127\.0\.0\.1/i.test(url);
const defaultPublicUrl = 'https://www.amayaar.in';

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: process.env.PORT || 5000,
  clientUrl: (isProd && isLocalUrl(rawClientUrl))
    ? defaultPublicUrl
    : (rawClientUrl || (isProd ? defaultPublicUrl : 'http://localhost:5173')),
  publicClientUrl: (process.env.PUBLIC_CLIENT_URL || '').trim().replace(/\/+$/, '') ||
    (!isLocalUrl(rawClientUrl) ? rawClientUrl : defaultPublicUrl),
  adminUrl: process.env.ADMIN_URL || 'http://localhost:5174',
  mongoUri: (process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/ama-yaar').trim(),
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || 'dev-access-secret',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret',
    accessExpires: process.env.JWT_ACCESS_EXPIRES || '1d',
    refreshExpires: process.env.JWT_REFRESH_EXPIRES || '30d',
  },
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
  },
  // Test payments are only the default outside production; production takes real payments
  // unless PAYMENT_MODE=fake is set on purpose.
  paymentMode: (process.env.PAYMENT_MODE || (isProd ? 'live' : 'fake')).trim().toLowerCase(),
  razorpay: {
    keyId: process.env.RAZORPAY_KEY_ID || '',
    keySecret: process.env.RAZORPAY_KEY_SECRET || '',
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  },
  smtp: {
    host: process.env.SMTP_HOST ? process.env.SMTP_HOST.trim() : undefined,
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER ? process.env.SMTP_USER.trim() : undefined,
    pass: process.env.SMTP_PASS ? process.env.SMTP_PASS.replace(/\s+/g, '') : undefined,
  },
  adminSeed: {
    email: process.env.ADMIN_SEED_EMAIL || 'admin@ama-yaar.com',
    password: process.env.ADMIN_SEED_PASSWORD || 'Admin@123',
  },
  shiprocket: {
    email: process.env.SHIPROCKET_EMAIL || '',
    password: process.env.SHIPROCKET_PASSWORD || '',
    pickupLocation: process.env.SHIPROCKET_PICKUP_LOCATION || 'Primary',
    token: process.env.SHIPROCKET_TOKEN || '',
    senderPincode: process.env.SHIPROCKET_SENDER_PINCODE || '110001',
  },
};
