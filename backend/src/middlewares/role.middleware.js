const ApiError = require('../utils/ApiError');

// Usage: router.get('/', authenticate, authorize('admin'), handler)
const authorize = (...allowedRoles) => (req, res, next) => {
  // A superadmin can do everything an admin can.
  const roles = allowedRoles.includes('admin') ? [...allowedRoles, 'superadmin'] : allowedRoles;
  if (!req.user || !roles.includes(req.user.role)) {
    return next(new ApiError(403, 'You do not have permission to perform this action'));
  }
  next();
};

module.exports = authorize;
