import Joi from 'joi';

const timePattern = /^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/;

export const trainerIdParamSchema = Joi.object({
  id: Joi.number().integer().positive().required(),
});

export const scheduleParamSchema = Joi.object({
  id: Joi.number().integer().positive().required(),
  scheduleId: Joi.number().integer().positive().required(),
});

export const getTrainersQuerySchema = Joi.object({
  is_active: Joi.boolean(),
});

export const availableTrainersQuerySchema = Joi.object({
  date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required().messages({
    'string.pattern.base': 'Format tanggal harus YYYY-MM-DD',
  }),
});

export const createTrainerSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required(),
  phone: Joi.string().trim().pattern(/^[0-9]{10,15}$/).required().messages({
    'string.pattern.base': 'Nomor HP harus berupa angka 10-15 digit',
  }),
  is_active: Joi.boolean().default(true),
});

export const updateTrainerSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100),
  phone: Joi.string().trim().pattern(/^[0-9]{10,15}$/),
  is_active: Joi.boolean(),
}).min(1);

export const createScheduleSchema = Joi.object({
  day_of_week: Joi.number().integer().min(0).max(6).required(),
  start_time: Joi.string().pattern(timePattern).required().messages({
    'string.pattern.base': 'Format start_time harus HH:MM atau HH:MM:SS',
  }),
  end_time: Joi.string().pattern(timePattern).required().messages({
    'string.pattern.base': 'Format end_time harus HH:MM atau HH:MM:SS',
  }),
  is_active: Joi.boolean().default(true),
});

export const updateScheduleSchema = Joi.object({
  day_of_week: Joi.number().integer().min(0).max(6),
  start_time: Joi.string().pattern(timePattern),
  end_time: Joi.string().pattern(timePattern),
  is_active: Joi.boolean(),
}).min(1);