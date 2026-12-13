import Joi from 'joi';

const MEMBERSHIP_STATUSES = ['AKTIF', 'AKAN_HABIS', 'KEDALUWARSA', 'DIBATALKAN'];

export const membershipIdParamSchema = Joi.object({
  id: Joi.number().integer().positive().required(),
});

export const getMembershipsQuerySchema = Joi.object({
  status: Joi.string().valid(...MEMBERSHIP_STATUSES),
  user_id: Joi.number().integer().positive(),
});

export const updateMembershipStatusSchema = Joi.object({
  status: Joi.string().valid(...MEMBERSHIP_STATUSES).required(),
});
