export const notFoundHandler = (req, res) => {
  return res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} tidak ditemukan`,
  });
};

export const globalErrorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || 500;
  let message = err.isOperational ? err.message : 'Terjadi kesalahan pada server';
  let errors = err.errors || null;

  // 1. Body JSON tidak valid (SyntaxError dari express.json)
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    message = 'Format JSON pada request body tidak valid';
  }

  // 2. Error JWT (fallback jika tidak tertangkap di middleware auth)
  if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Token autentikasi tidak valid';
  } else if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Sesi login telah berakhir, silakan login ulang';
  }

  // 3. Error PostgreSQL umum
  if (err.code === '22P02') {
    statusCode = 400;
    message = 'Format parameter atau tipe data tidak valid';
  } else if (err.code === '23505') {
    statusCode = 409;
    message = 'Data duplikat atau jadwal sudah terpakai';
  } else if (err.code === '23503') {
    statusCode = 400;
    message = 'Referensi data terkait tidak ditemukan';
  } else if (err.code === '23514') {
    statusCode = 400;
    message = 'Data melanggar aturan validasi sistem';
  }

  if (process.env.NODE_ENV !== 'production' && statusCode >= 500) {
    console.error('[ERROR]', err);
  }

  return res.status(statusCode).json({
    success: false,
    message,
    ...(errors && { errors }),
  });
};