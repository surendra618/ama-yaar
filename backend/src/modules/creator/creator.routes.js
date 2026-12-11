const express = require('express');
const controller = require('./creator.controller');
const authenticate = require('../../middlewares/auth.middleware');
const role = require('../../middlewares/role.middleware');
const rateLimit = require('express-rate-limit');
const { authLimiter } = require('../../middlewares/rateLimiter.middleware');

// Referral link opens: generous, but stops scripted click flooding.
const trackLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

const router = express.Router();

// Public click tracking & pre-check
router.post('/track', trackLimiter, controller.track);
router.post('/check', authLimiter, controller.checkAvailability);

// Creator Routes
// Applicants are signed in first (the apply page verifies their email by code).
router.post('/apply', authenticate, controller.apply);
router.get('/profile', authenticate, controller.getProfile);
router.get('/dashboard', authenticate, controller.getDashboard);
router.put('/bank-details', authenticate, controller.updateBank);
router.post('/payout-request', authenticate, controller.requestPayout);
router.post('/coupon-request', authenticate, controller.requestCoupon);

// Admin Routes
router.get('/admin/list', authenticate, role('admin', 'superadmin'), controller.listAdmin);
router.patch('/admin/:id/status', authenticate, role('admin', 'superadmin'), controller.updateStatusAdmin);
router.patch('/admin/:id/settings', authenticate, role('admin', 'superadmin'), controller.updateSettingsAdmin);
router.post('/admin/:id/reissue-coupon', authenticate, role('admin', 'superadmin'), controller.reissueCouponAdmin);
router.patch('/admin/:id/coupon-status', authenticate, role('admin', 'superadmin'), controller.toggleCouponStatusAdmin);
router.post('/admin/:id/reject-coupon', authenticate, role('admin', 'superadmin'), controller.rejectCouponAdmin);
router.patch('/admin/:id/featured-products', authenticate, role('admin', 'superadmin'), controller.updateFeaturedProductsAdmin);
router.get('/admin/:id/product-stats', authenticate, role('admin', 'superadmin'), controller.productStatsAdmin);
router.get('/admin/payouts', authenticate, role('admin', 'superadmin'), controller.listPayoutsAdmin);
router.patch('/admin/payouts/:id', authenticate, role('admin', 'superadmin'), controller.processPayoutAdmin);

module.exports = router;
