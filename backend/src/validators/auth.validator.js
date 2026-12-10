import Joi from 'joi';

export const registerSchema = Joi.object({
  name: Joi.string().trim().min(2).max(120).required().messages({
    'string.min': 'Nama minimal 2 karakter',
    'any.required': 'Nama wajib diisi',
  }),
  phone: Joi.string().trim().min(9).max(20).required().messages({
    'string.min': 'Nomor HP terlalu pendek',
    'any.required': 'Nomor HP wajib diisi',
  }),
  password: Joi.string().min(6).max(100).required().messages({
    'string.min': 'Password minimal 6 karakter',
    'any.required': 'Password wajib diisi',
  }),
});

export const loginSchema = Joi.object({
  phone: Joi.string().trim().min(9).max(20).required().messages({
    'any.required': 'Nomor HP wajib diisi',
  }),
  password: Joi.string().required().messages({
    'any.required': 'Password wajib diisi',
  }),
});