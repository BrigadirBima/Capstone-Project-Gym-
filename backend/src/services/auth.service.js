import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pool from '../config/db.js';
import AppError from '../utils/appError.js';
import { normalizePhone } from '../utils/phone.js';

function signToken(user) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new AppError('JWT_SECRET belum diisi pada .env', 500);
  }

  return jwt.sign(
    { sub: user.id, role: user.role},
    secret,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d'},
  );
}

export async function register({ name, phone, password }) {
  const normalizedPhone = normalizePhone(phone);

  const existing = await pool.query(
    'SELECT id FROM users WHERE phone = $1',
    [normalizedPhone],
  );

  if (existing.rowCount > 0) {
    throw new AppError('nomor hp sudah terdaftar', 409);
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const { rows } = await pool.query(
    `INSERT INTO users (name, phone, password_hash, role)
    VALUES ($1, $2, $3, 'USER')
    RETURNING id, name, phone, role, is_active, created_at
    `,
    [name.trim(), normalizedPhone, passwordHash],
  );

  const user = rows[0];
  const token = signToken(user);

  return { user, token };
}

export async function login({ phone, password }) {
  const normalizedPhone = normalizePhone(phone);
  const { rows } = await pool.query(
    `SELECT id, name, phone, password_hash, role, is_active, created_at
     FROM users
     WHERE phone = $1`,
    [normalizedPhone],
  );

  const user = rows[0];

  if (!user) {
    throw new AppError('Nomor HP atau password salah', 401);
  }

  if (!user.is_active) {
    throw new AppError('Akun tidak aktif. Silakan hubungi admin', 403);
  }

  const isMatch = await bcrypt.compare(password, user.password_hash);

  if (!isMatch) {
    throw new AppError('Nomor HP atau password salah', 401);
  }

  const { password_hash: removed, ...safeUser } = user;
  const token = signToken(safeUser);

  return { user: safeUser, token };
}

export async function getMe(userId) {
  const { rows } = await pool.query(
    `SELECT id, name, phone, role, is_active, created_at
     FROM users
     WHERE id = $1`,
    [userId],
  );

  if (rows.length === 0) {
    throw new AppError('User tidak ditemukan', 404);
  }
  
  return rows[0];
}