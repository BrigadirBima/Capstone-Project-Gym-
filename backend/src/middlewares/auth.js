import jwt from 'jsonwebtoken';
import pool from '../config/db.js';
import AppError from '../utils/appError.js';

export async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization || '';

  if (!authHeader.startsWith('Bearer ')) {
    return next(new AppError('Token autentikasi tidak ditemukan', 401));
  }

  const token = authHeader.slice(7).trim();
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    return next(new AppError('JWT_SECRET belum diisi di file .env', 500));
  }

  let payload;

  try {
    payload = jwt.verify(token, secret);
  } catch {
    return next(new AppError('Token tidak valid atau sudah kedaluwarsa', 401));
  }

  const { rows } = await pool.query(
    'SELECT id, name, phone, role, is_active FROM users WHERE id = $1',
    [payload.sub],
  );

  const user = rows[0];
  if (!user || !user.is_active) {
    return next(new AppError('Akun tidak valid atau non-aktif', 401));
  }

  req.user = user;
  next();
}

export function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return next(new AppError('Kamu tidak memiliki akses untuk fitur ini', 403));
    }
    
    next();
  };
}