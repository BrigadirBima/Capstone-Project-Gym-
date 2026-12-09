import 'dotenv/config';
import app from './src/app.js';
import pool from './src/config/db.js';

const PORT = process.env.PORT || 3000;

async function startServer() {
  try {
    await pool.query('SELECT 1');
    console.log('Koneksi ke PostgreSQL berhasil');

    app.listen(PORT, () => {
      console.log(`Server berjalan di http://localhost:${PORT}/api/v1`);
    });
  } catch (err) {
    console.error('Gagal menjalankan server: ', err.message);
    process.exit(1);
  }
}

startServer();