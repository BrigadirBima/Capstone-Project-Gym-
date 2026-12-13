import Joi from 'joi';

const TOKEN_TYPES = ['GYM_DAILY', 'PT_SESSION'];
const TRANSACTION_REASONS = [
  'PURCHASE',
  'REDEEM_GYM_DAILY',
  'BOOKING_PT',
  'REFUND_CANCEL',
  'ADMIN_ADJUSTMENT',
];

export const userIdParamSchema = Joi.object({
  userId: Joi.number().integer().positive().required(),
});

export const getTokenTransactionsQuerySchema = Joi.object({
  token_type: Joi.string().valid(...TOKEN_TYPES),
  reason: Joi.string().valid(...TRANSACTION_REASONS),
});

export const adjustTokenSchema = Joi.object({
  user_id: Joi.number().integer().positive().required(),
  token_type: Joi.string().valid(...TOKEN_TYPES).required(),
  change_amount: Joi.number().integer().invalid(0).required().messages({
    'any.invalid': 'change_amount tidak boleh bernilai 0',
  }),
});