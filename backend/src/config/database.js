import pg from 'pg';

const { Pool } = pg;

const connectionString =
  process.env.DATABASE_URL || process.env.POSTGRES_URL || null;

export const pool = connectionString
  ? new Pool({
      connectionString,
      ssl: connectionString.includes('localhost')
        ? false
        : { rejectUnauthorized: false },
    })
  : new Pool({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT) || 5432,
      database: process.env.DB_NAME,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
    });

export const query = (text, params) => pool.query(text, params);
