import Joi from 'joi';

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

export const runRetentionSchema = Joi.object({
  run_date: Joi.string().pattern(datePattern).messages({
    'string.pattern.base': 'Format run_date harus YYYY-MM-DD',
  }),
  dry_run: Joi.boolean().default(false),
  send_wa: Joi.boolean().default(true),
  limit: Joi.number().integer().min(1).max(100),
  override_phone: Joi.string()
    .trim()
    .pattern(/^[0-9]{10,15}$/)
    .messages({
      'string.pattern.base': 'override_phone harus berupa angka 10-15 digit',
    }),
});

export const runPtReminderSchema = Joi.object({
  run_date: Joi.string().pattern(datePattern).messages({
    'string.pattern.base': 'Format run_date harus YYYY-MM-DD',
  }),
  dry_run: Joi.boolean().default(false),
  send_wa: Joi.boolean().default(true),
  override_phone: Joi.string()
    .trim()
    .pattern(/^[0-9]{10,15}$/)
    .messages({
      'string.pattern.base': 'override_phone harus berupa angka 10-15 digit',
    }),
});

export const getReminderLogsQuerySchema = Joi.object({
  status: Joi.string().valid('SCHEDULED', 'SENT', 'FAILED', 'CANCELLED'),
  type: Joi.string().valid('H7', 'H5', 'H2', 'H0', 'PT_SESSION', 'PAYMENT'),
  membership_id: Joi.number().integer().positive(),
  limit: Joi.number().integer().min(1).max(200).default(50),
});

export const getRiskPredictionsQuerySchema = Joi.object({
  risk_level: Joi.string().valid('TINGGI', 'SEDANG', 'RENDAH'),
  membership_id: Joi.number().integer().positive(),
  limit: Joi.number().integer().min(1).max(200).default(50),
});