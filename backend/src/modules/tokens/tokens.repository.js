import { pool, query } from '../../config/database.js';
import { AppError } from '../../utils/app-error.js';

export const findUserById = async (userId) => {
  const { rows } = await query(
    `SELECT id, name, phone, role, is_active FROM users WHERE id = $1`,
    [userId]
  );
  return rows[0] || null;
};

export const findTokensByUserId = async (userId) => {
  const sql = `
    SELECT id, user_id, token_type, balance, updated_at
    FROM tokens
    WHERE user_id = $1
    ORDER BY token_type ASC
  `;
  const { rows } = await query(sql, [userId]);
  return rows;
};

export const findTokenTransactions = async ({
  userId,
  tokenType = null,
  reason = null,
}) => {
  const conditions = ['tt.user_id = $1'];
  const params = [userId];

  if (tokenType) {
    params.push(tokenType);
    conditions.push(`t.token_type = $${params.length}`);
  }

  if (reason) {
    params.push(reason);
    conditions.push(`tt.reason = $${params.length}`);
  }

  const sql = `
    SELECT
      tt.id,
      tt.token_id,
      t.token_type,
      tt.user_id,
      tt.order_id,
      tt.change_amount,
      tt.balance_after,
      tt.reason,
      tt.reference_type,
      tt.reference_id,
      tt.created_at
    FROM token_transactions tt
    JOIN tokens t ON t.id = tt.token_id
    WHERE ${conditions.join(' AND ')}
    ORDER BY tt.created_at DESC, tt.id DESC
  `;

  const { rows } = await query(sql, params);
  return rows;
};

export const adjustUserToken = async ({ userId, tokenType, changeAmount, adminId }) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Pastikan baris wallet token tersedia sebelum dikunci
    await client.query(
      `
        INSERT INTO tokens (user_id, token_type, balance, updated_at)
        VALUES ($1, $2, 0, NOW())
        ON CONFLICT (user_id, token_type) DO NOTHING
      `,
      [userId, tokenType]
    );

    const tokenRes = await client.query(
      `
        SELECT id, user_id, token_type, balance
        FROM tokens
        WHERE user_id = $1 AND token_type = $2
        FOR UPDATE
      `,
      [userId, tokenType]
    );

    const currentToken = tokenRes.rows[0];
    const newBalance = currentToken.balance + changeAmount;

    if (newBalance < 0) {
      throw new AppError(
        `Saldo token ${tokenType} tidak mencukupi (saldo saat ini: ${currentToken.balance})`,
        400
      );
    }

    const updatedTokenRes = await client.query(
      `
        UPDATE tokens
        SET balance = $1, updated_at = NOW()
        WHERE id = $2
        RETURNING id, user_id, token_type, balance, updated_at
      `,
      [newBalance, currentToken.id]
    );

    const txRes = await client.query(
      `
        INSERT INTO token_transactions (
          token_id, user_id, order_id, change_amount, balance_after, reason, reference_type, reference_id
        )
        VALUES ($1, $2, NULL, $3, $4, 'ADMIN_ADJUSTMENT', 'ADMIN', $5)
        RETURNING
          id, token_id, user_id, order_id, change_amount, balance_after,
          reason, reference_type, reference_id, created_at
      `,
      [currentToken.id, userId, changeAmount, newBalance, adminId]
    );

    await client.query('COMMIT');

    return {
      token: updatedTokenRes.rows[0],
      transaction: txRes.rows[0],
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};