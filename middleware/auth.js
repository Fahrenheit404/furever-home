const { HttpError } = require('../utils/validation');

// Check roles before entering a protected controller.
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.redirect('/login');
    if (roles.length && !roles.includes(req.user.role)) {
      return next(new HttpError(403, 'Your account does not have permission to do that.'));
    }
    next();
  };
}
module.exports = { requireRole };
