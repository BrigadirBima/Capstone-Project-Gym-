import { AppError } from '../utils/app-error.js';

export const validate = (schema, source = 'body') => (req, res, next) => {
  const { error, value } = schema.validate(req[source], {
    abortEarly: false,
    stripUnknown: true,
  });

  if (error) {
    const details = error.details.map((item) => ({
      field: item.path.join('.'),
      message: item.message.replace(/"/g, ''),
    }));
    return next(new AppError('Data input tidak valid', 400, details));
  }

  if (source === 'body') {
    req.body = value;
  }

  return next();
};