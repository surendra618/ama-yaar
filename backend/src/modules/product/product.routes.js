const express = require('express');
const multer = require('multer');
const controller = require('./product.controller');
const authenticate = require('../../middlewares/auth.middleware');
const role = require('../../middlewares/role.middleware');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB
});

const router = express.Router();

// Inactive products and stock counts are for admins. A request that asks for them must carry a
// valid admin login (an expired one gets 401, so the admin panel refreshes it); everyone else
// gets the public catalogue.
function adminViewGuard(req, res, next) {
  const q = req.query || {};
  const wantsAdminView = q.includeInactive === 'true'
    || q.isActive === 'false'
    || q.activeOnly === 'false'
    || q.includeCounts === 'true';
  if (!wantsAdminView) return authenticate.optionalAuth(req, res, next);
  return authenticate(req, res, (err) => {
    if (err) return next(err);
    return role('admin')(req, res, next);
  });
}

router.get('/', adminViewGuard, controller.list);
router.get('/filters', controller.getFilterOptions);
router.get('/sample-template', controller.downloadSampleTemplate);
router.get('/:id', adminViewGuard, controller.getById);

router.post('/bulk-upload', authenticate, role('admin'), upload.single('file'), controller.bulkUpload);
router.post('/', authenticate, role('admin'), controller.create);
router.put('/:id', authenticate, role('admin'), controller.update);
router.delete('/:id', authenticate, role('admin'), controller.remove);

module.exports = router;
