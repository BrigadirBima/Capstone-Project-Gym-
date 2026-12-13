import Joi from 'joi';

export const midtransWebhookSchema = Joi.object({
  order_id: Joi.string().trim().required(),
  status_code: Joi.string().trim().required(),
  gross_amount: Joi.alternatives().try(Joi.string(), Joi.number()).required(),
  signature_key: Joi.string().trim().required(),
  transaction_status: Joi.string().trim().required(),
  fraud_status: Joi.string().trim().optional(),
}).unknown(true); // izinkan field tambahan bawaan dari payload Midtrans