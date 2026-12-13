import Joi from 'joi';

export const userIdParamSchema = Joi.object({
  id: Joi.number().integer().positive().required(),
});

export const getDashboardQuerySchema = Joi.object({
  month: Joi.string()
    .pattern(/^\d{4}-(0[1-9]|1[0-2])$/)
    .messages({
      'string.pattern.base': 'Format month harus YYYY-MM',
    }),
});

export const getRiskMonitorQuerySchema = Joi.object({
  risk_level: Joi.string().valid('TINGGI', 'SEDANG', 'RENDAH'),
  membership_status: Joi.string().valid('AKTIF', 'AKAN_HABIS', 'KEDALUWARSA', 'DIBATALKAN'),
  limit: Joi.number().integer().min(1).max(200).default(50),
});

export const getUsersQuerySchema = Joi.object({
  role: Joi.string().valid('ADMIN', 'USER'),
  is_active: Joi.boolean(),
  search: Joi.string().trim().max(100),
  limit: Joi.number().integer().min(1).max(200).default(50),
  offset: Joi.number().integer().min(0).default(0),
});

export const updateUserStatusSchema = Joi.object({
  is_active: Joi.boolean().required(),
});

export const getWebhookLogsQuerySchema = Joi.object({
  signature_valid: Joi.boolean(),
  gateway_ref: Joi.string().trim().max(100),
  limit: Joi.number().integer().min(1).max(200).default(50),
});