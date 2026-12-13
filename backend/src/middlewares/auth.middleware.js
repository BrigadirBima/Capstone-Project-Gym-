import jwt from 'jsonwebtoken';
import { AppError } from '../utils/app-error.js';

export const authenticate = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new AppError('Token autentikasi tidak ditemukan', 401));
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded; // { id, role, phone }
    return next();
  } catch (err) {
    return next(new AppError('Token tidak valid atau sudah kedaluwarsa', 401));
  }
};