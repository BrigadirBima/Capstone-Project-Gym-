import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import dotenv from 'dotenv';

const { Pool } = pg;
const __dirname = import.meta.dirname;

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const TABLES = [
  'users',
  'membership_plans',
  'orders',
  'payments',
  'payment_webhook_logs',
  'memberships',
  'tokens',
  'token_transactions',
  'gym_daily_accesses',
  'trainers',
  'trainer_schedules',
  'pt_bookings',
  'risk_predictions',
  'reminder_logs',
];

async function runSeed() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL belum diisi pada .env');
  }

  const isLocal = /localhost|127\.0\.0\.1/.test(connectionString);
  const pool = new Pool({
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });

  try {
    const seedPath = path.join(__dirname, 'seed.sql');
    const sql = fs.readFileSync(seedPath, 'utf8');

    console.log('Menjalankan seed sql');
    await pool.query(sql);

    const adminHash = await bcrypt.hash('admin123', 10);
    const userHash = await bcrypt.hash('member123', 10);

    await pool.query(`UPDATE users SET password_hash = $1 WHERE role = 'ADMIN'`, [adminHash]);
    await pool.query(`UPDATE users SET password_hash = $1 WHERE role = 'USER'`, [userHash]);

    console.log('\nRingkasan isi tabel: ');
    for (const table of TABLES) {
      const { rows } = await pool.query(`SELECT COUNT(*)::int AS total FROM ${table}`);
      console.log(`- ${table}: ${rows[0].total} baris`);
    }

    console.log('\nAkun uji coba:');
    console.log('- ADMIN : 6281200009001 / admin123');
    console.log('- USER  : 6281355219012 / member123');
  } finally {
    await pool.end();
  }
}

runSeed().catch((err) => {
  console.error('Gagal menjalankan seeder: ', err.message);
  process.exitCode = 1;
})