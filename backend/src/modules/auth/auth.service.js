import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { AppError } from '../../utils/app-error.js';
import * as authRepo from './auth.repository.js';

const signToken = (user) => {
  return jwt.sign(
    { id: user.id, role: user.role, phone: user.phone },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
};

const phoneVariants = (raw) => {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (digits.startsWith('62')) return [digits, `0${digits.slice(2)}`];
  if (digits.startsWith('0')) return [digits, `62${digits.slice(1)}`];
  return [digits];
};

const findUserByPhoneFlexible = async (phone) => {
  for (const variant of phoneVariants(phone)) {
    const user = await authRepo.findUserByPhone(variant);
    if (user) return user;
  }
  return null;
};

export const register = async ({ name, phone, password }) => {
  const existingUser = await findUserByPhoneFlexible(phone);
  if (existingUser) {
    throw new AppError('Nomor HP sudah terdaftar', 409);
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await authRepo.createUser({
    name,
    phone,
    passwordHash,
    role: 'USER', // registrasi publik selalu USER
  });

  const token = signToken(user);
  return { user, token };
};

export const login = async ({ phone, password }) => {
  const user = await findUserByPhoneFlexible(phone);
  if (!user) {
    throw new AppError('Nomor HP atau password salah', 401);
  }

  if (!user.is_active) {
    throw new AppError('Akun Anda sedang dinonaktifkan, hubungi admin', 403);
  }

  const isMatch = await bcrypt.compare(password, user.password_hash);
  if (!isMatch) {
    throw new AppError('Nomor HP atau password salah', 401);
  }

  const token = signToken(user);
  const { password_hash, ...safeUser } = user;

  return { user: safeUser, token };
};

export const adminLogin = async ({ username, password }) => {
  const user = await authRepo.findAdminByUsername(username);
  if (!user) {
    throw new AppError('Username atau password salah', 401);
  }

  if (user.role !== 'ADMIN') {
    throw new AppError('Akun ini bukan akun Admin', 403);
  }

  if (!user.is_active) {
    throw new AppError('Akun Anda sedang dinonaktifkan, hubungi admin', 403);
  }

  const isMatch = await bcrypt.compare(password, user.password_hash);
  if (!isMatch) {
    throw new AppError('Username atau password salah', 401);
  }

  const token = signToken(user);
  const { password_hash, ...safeUser } = user;

  return { user: safeUser, token };
};

export const getProfile = async (userId) => {
  const user = await authRepo.findUserById(userId);
  if (!user) {
    throw new AppError('User tidak ditemukan', 404);
  }
  return user;
};