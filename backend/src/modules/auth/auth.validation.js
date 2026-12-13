import Joi from 'joi';

export const registerSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required(),
  phone: Joi.string().trim().pattern(/^[0-9]{10,15}$/).required().messages({
    'string.pattern.base': 'Nomor HP harus berupa angka 10-15 digit',
  }),
  password: Joi.string().min(6).max(100).required(),
});

export const loginSchema = Joi.object({
  phone: Joi.string().trim().pattern(/^[0-9]{10,15}$/).required(),
  password: Joi.string().required(),
});