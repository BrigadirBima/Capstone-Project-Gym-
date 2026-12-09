import AppError from "../utils/appError.js";

const validate = (schema, property = 'body') => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req[property], {
      abortEarly: false,
      stripUnknown: true,
      convert: true,
    });

    if (error) {
      const details = error.details.map((d) => ({
        field: d.path.join('.'),
        message: d.message.replace(/"/g, ''),
      }));

      return next(new AppError('Validasi input gagal', 400, details));
    }

    if (property === 'query') {
      req.validatedQuery = value;
    } else {
      req[property] = value;
    }

    next();
  };
};

export default validate;