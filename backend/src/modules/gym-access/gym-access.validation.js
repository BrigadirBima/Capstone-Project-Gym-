import Joi from 'joi';

const ACCESS_STATUSES = ['ACTIVE', 'CANCELLED'];

const validDateValidator = (value, helpers) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return helpers.message('Format tanggal harus YYYY-MM-DD');
  }

  const [year, month, day] = value.split('-').map(Number);
  const dateObj = new Date(Date.UTC(year, month - 1, day));
  const isValid =
    dateObj.getUTCFullYear() === year &&
    dateObj.getUTCMonth() === month - 1 &&
    dateObj.getUTCDate() === day;

  if (!isValid) {
    return helpers.message('Tanggal kalender tidak valid');
  }

  return value;
};

export const accessIdParamSchema = Joi.object({
  id: Joi.number().integer().positive().required(),
});

export const redeemDailyAccessSchema = Joi.object({
  access_date: Joi.string().custom(validDateValidator).required(),
});

export const checkGymAccessQuerySchema = Joi.object({
  date: Joi.string().custom(validDateValidator).required(),
});

export const getMyAccessQuerySchema = Joi.object({
  status: Joi.string().valid(...ACCESS_STATUSES),
  month: Joi.string()
    .pattern(/^\d{4}-(0[1-9]|1[0-2])$/)
    .messages({
      'string.pattern.base': 'Format month harus YYYY-MM',
    }),
});

export const getAllAccessQuerySchema = Joi.object({
  date: Joi.string().custom(validDateValidator),
  status: Joi.string().valid(...ACCESS_STATUSES),
  user_id: Joi.number().integer().positive(),
});