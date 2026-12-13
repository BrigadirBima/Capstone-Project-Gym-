import Joi from 'joi';

const BOOKING_STATUSES = ['BOOKED', 'CANCELLED', 'COMPLETED', 'NO_SHOW'];
const ADMIN_FINAL_STATUSES = ['COMPLETED', 'NO_SHOW'];
const timePattern = /^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/;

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

export const bookingIdParamSchema = Joi.object({
  id: Joi.number().integer().positive().required(),
});

export const createPtBookingSchema = Joi.object({
  trainer_id: Joi.number().integer().positive().required(),
  session_date: Joi.string().custom(validDateValidator).required(),
  start_time: Joi.string().pattern(timePattern).required().messages({
    'string.pattern.base': 'Format start_time harus HH:MM atau HH:MM:SS',
  }),
  end_time: Joi.string().pattern(timePattern).required().messages({
    'string.pattern.base': 'Format end_time harus HH:MM atau HH:MM:SS',
  }),
});

export const getMyBookingsQuerySchema = Joi.object({
  status: Joi.string().valid(...BOOKING_STATUSES),
  month: Joi.string()
    .pattern(/^\d{4}-(0[1-9]|1[0-2])$/)
    .messages({
      'string.pattern.base': 'Format month harus YYYY-MM',
    }),
});

export const getAllBookingsQuerySchema = Joi.object({
  status: Joi.string().valid(...BOOKING_STATUSES),
  date: Joi.string().custom(validDateValidator),
  trainer_id: Joi.number().integer().positive(),
  user_id: Joi.number().integer().positive(),
});

export const updateBookingStatusSchema = Joi.object({
  status: Joi.string().valid(...ADMIN_FINAL_STATUSES).required(),
});