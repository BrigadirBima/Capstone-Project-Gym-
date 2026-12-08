import fs from 'fs';
import path from 'path';
import pg from 'pg';
import dotenv from 'dotenv';

const { pool } = pg;
const __dirname = import.meta.dirname;

dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function initSchema() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL belum diisi pada .env');
  }
  
  const isLocal = /localhost|127\.0\.0\.1/.test(connectionString);
  const pool = new pool({
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });

  try { 
    const schemaPath = path.join(__dirname, 'schema.sql');
    const sql = fs.readFileSync(schemaPath, 'utf8');

    console.log('Menjalankan schema sql');
    await pool.query(sql);
    console.log('Berhasil: 14 tabel dan 12 tipe ENUM telah dibuat');
  } finally {
    await pool.end();
  }
}

initSchema().catch((err) => {
  console.error('Gagal inisialisasi schema:', err.message);
  process.exitCode = 1;
})