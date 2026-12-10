const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Terjadi kesalahan pada server';
  const details = err.details || null;

  if (err.code === '23505') {
    statusCode = 400;
    message = 'Data sudah ada';
  } else if (err.code === '23503') {
    statusCode = 400;
    message = "Referensi data tidak ditemukan";
  } else if (err.code === '23514' || err.code === '22P02') {
    statusCode = 400;
    message = 'Format data tidak valid';
  }

  if (process.env.NODE_ENV === 'development' && statusCode === 500) {
    console.error(err);
  }
  
  res.status(statusCode).json({
    success: false,
    message,
    ...(details ? { errors: details } : {}),
  });
};

export default errorHandler;