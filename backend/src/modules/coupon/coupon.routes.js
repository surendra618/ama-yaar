const express = require('express');
const controller = require('./coupon.controller');
const authenticate = require('../../middlewares/auth.middleware');
const { optionalAuth } = require('../../middlewares/auth.middleware');
const role = require('../../middlewares/role.middleware');
const validate = require('../../middlewares/validate.middleware');
const { createSchema, updateSchema, validateCouponSchema } = require('./coupon.validation');

const router = express.Router();

router.get('/', authenticate, role('admin'), controller.list);
router.get('/active', optionalAuth, controller.getActiveCoupons);
router.post('/validate', authenticate, validate(validateCouponSchema), controller.validateCoupon);
router.get('/:id', authenticate, role('admin'), controller.getById);
router.post('/', authenticate, role('admin'), validate(createSchema), controller.create);
router.put('/:id', authenticate, role('admin'), validate(updateSchema), controller.update);
router.delete('/:id', authenticate, role('admin'), controller.remove);

module.exports = router;
