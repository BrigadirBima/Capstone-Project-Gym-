import AppError from '../utils/appError.js';

const notFound = (req, res, next) => {
  next(new AppError(`Endpoint tidak ditemukan: ${req.method} ${req.originalUrl}`, 404));
}

export default notFound;