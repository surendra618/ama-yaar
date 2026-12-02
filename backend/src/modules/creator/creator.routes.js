const express = require('express');
const controller = require('./creator.controller');
const authenticate = require('../../middlewares/auth.middleware');
const role = require('../../middlewares/role.middleware');

const router = express.Router();

// Public click tracking & pre-check
router.post('/track', controller.track);
router.post('/check', controller.checkAvailability);

// Creator Routes
router.post('/apply', authenticate.optionalAuth, controller.apply);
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
router.patch('/admin/:id/featured-products', authenticate, role('admin', 'superadmin'), controller.updateFeaturedProductsAdmin);
router.get('/admin/:id/product-stats', authenticate, role('admin', 'superadmin'), controller.productStatsAdmin);
router.get('/admin/payouts', authenticate, role('admin', 'superadmin'), controller.listPayoutsAdmin);
router.patch('/admin/payouts/:id', authenticate, role('admin', 'superadmin'), controller.processPayoutAdmin);

module.exports = router;
