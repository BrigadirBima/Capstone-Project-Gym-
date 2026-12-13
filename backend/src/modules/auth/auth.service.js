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

export const register = async ({ name, phone, password }) => {
  const existingUser = await authRepo.findUserByPhone(phone);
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
  const user = await authRepo.findUserByPhone(phone);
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

export const getProfile = async (userId) => {
  const user = await authRepo.findUserById(userId);
  if (!user) {
    throw new AppError('User tidak ditemukan', 404);
  }
  return user;
};