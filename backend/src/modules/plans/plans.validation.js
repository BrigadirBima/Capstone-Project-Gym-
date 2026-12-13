import Joi from 'joi';

const CATEGORIES = ['GYM_REGULER', 'PT_TOPUP', 'BUNDLING'];

export const planIdParamSchema = Joi.object({
  id: Joi.number().integer().positive().required(),
});

export const getPlansQuerySchema = Joi.object({
  category: Joi.string().valid(...CATEGORIES),
  is_active: Joi.boolean(),
});

export const createPlanSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required(),
  category: Joi.string().valid(...CATEGORIES).required(),
  duration_days: Joi.number().integer().min(0).default(0),
  gym_daily_token_amount: Joi.number().integer().min(0).default(0),
  pt_token_amount: Joi.number().integer().min(0).default(0),
  price: Joi.number().min(0).required(),
  is_active: Joi.boolean().default(true),
});

export const updatePlanSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100),
  category: Joi.string().valid(...CATEGORIES),
  duration_days: Joi.number().integer().min(0),
  gym_daily_token_amount: Joi.number().integer().min(0),
  pt_token_amount: Joi.number().integer().min(0),
  price: Joi.number().min(0),
  is_active: Joi.boolean(),
}).min(1);