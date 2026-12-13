import Joi from 'joi';

const PAYMENT_METHODS = [
  'QRIS',
  'VA_BCA',
  'VA_BRI',
  'VA_MANDIRI',
  'EWALLET_GOPAY',
  'EWALLET_OVO',
];

const ORDER_STATUSES = ['PENDING', 'PAID', 'CANCELLED', 'EXPIRED'];

export const orderIdParamSchema = Joi.object({
  id: Joi.number().integer().positive().required(),
});

export const getOrdersQuerySchema = Joi.object({
  status: Joi.string().valid(...ORDER_STATUSES),
});

export const createOrderSchema = Joi.object({
  plan_id: Joi.number().integer().positive().required(),
  method: Joi.string().valid(...PAYMENT_METHODS).required(),
});