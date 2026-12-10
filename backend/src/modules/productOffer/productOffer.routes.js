const express = require('express');
const controller = require('./productOffer.controller');
const authenticate = require('../../middlewares/auth.middleware');
const role = require('../../middlewares/role.middleware');

const router = express.Router();

router.get('/public', controller.listPublic);
router.get('/', authenticate, role('admin'), controller.listAdmin);
router.get('/:id', authenticate, role('admin'), controller.getById);
router.post('/', authenticate, role('admin'), controller.create);
router.put('/:id', authenticate, role('admin'), controller.update);
router.delete('/:id', authenticate, role('admin'), controller.remove);

module.exports = router;
