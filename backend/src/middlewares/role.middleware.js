import { AppError } from '../utils/app-error.js';

export const authorize = (...allowedRoles) => (req, res, next) => {
  if (!req.user || !allowedRoles.includes(req.user.role)) {
    return next(new AppError('Anda tidak memiliki izin untuk mengakses fitur ini', 403));
  }

  return next();
};