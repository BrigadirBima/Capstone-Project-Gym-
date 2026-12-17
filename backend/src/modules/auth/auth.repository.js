import { query } from '../../config/database.js';

export const findUserByPhone = async (phone) => {
  const sql = `
    SELECT id, name, phone, password_hash, role, is_active, created_at
    FROM users
    WHERE phone = $1
  `;
  const { rows } = await query(sql, [phone]);
  return rows[0] || null;
};

export const findAdminByUsername = async (username) => {
  const sql = `
    SELECT id, name, username, phone, password_hash, role, is_active, created_at
    FROM users
    WHERE LOWER(username) = LOWER($1)
  `;
  const { rows } = await query(sql, [username]);
  return rows[0] || null;
};

export const findUserById = async (id) => {
  const sql = `
    SELECT id, name, username, phone, role, is_active, created_at
    FROM users
    WHERE id = $1
  `;
  const { rows } = await query(sql, [id]);
  return rows[0] || null;
};

export const createUser = async ({ name, phone, passwordHash, role = 'USER' }) => {
  const sql = `
    INSERT INTO users (name, phone, password_hash, role)
    VALUES ($1, $2, $3, $4)
    RETURNING id, name, phone, role, is_active, created_at
  `;
  const { rows } = await query(sql, [name, phone, passwordHash, role]);
  return rows[0];
};