import { pool, query } from '../../config/database.js';

export const insertWebhookLog = async ({ paymentId, payload, signatureValid }) => {
  const sql = `
    INSERT INTO payment_webhook_logs (payment_id, payload, signature_valid)
    VALUES ($1, $2::jsonb, $3)
    RETURNING id
  `;
  const { rows } = await query(sql, [paymentId, JSON.stringify(payload), signatureValid]);
  return rows[0];
};

export const findPaymentOrderByGatewayRef = async (gatewayRef) => {
  const sql = `
    SELECT
      p.id AS payment_id,
      p.order_id,
      p.gateway_ref,
      p.amount AS payment_amount,
      p.status AS payment_status,
      o.user_id,
      o.plan_id,
      o.total_amount,
      o.status AS order_status,
      mp.name AS plan_name,
      mp.category AS plan_category,
      mp.duration_days,
      mp.gym_daily_token_amount,
      mp.pt_token_amount
    FROM payments p
    JOIN orders o ON o.id = p.order_id
    JOIN membership_plans mp ON mp.id = o.plan_id
    WHERE p.gateway_ref = $1
  `;
  const { rows } = await query(sql, [gatewayRef]);
  return rows[0] || null;
};

export const markOrderAndPaymentFailed = async ({
  orderId,
  paymentId,
  orderStatus,
  paymentStatus = 'FAILED',
}) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    await client.query(
      `UPDATE payments SET status = $1 WHERE id = $2 AND status = 'PENDING'`,
      [paymentStatus, paymentId]
    );

    await client.query(
      `UPDATE orders SET status = $1 WHERE id = $2 AND status = 'PENDING'`,
      [orderStatus, orderId]
    );

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const settleOrderAndActivateBenefits = async ({
  orderId,
  paymentId,
  userId,
  planId,
  durationDays,
  gymDailyTokenAmount,
  ptTokenAmount,
}) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const lockRes = await client.query(
      `SELECT id, status FROM orders WHERE id = $1 FOR UPDATE`,
      [orderId]
    );

    if (lockRes.rows[0]?.status === 'PAID') {
      await client.query('COMMIT');
      return { alreadyProcessed: true };
    }

    // 1. Update status payment & order menjadi PAID
    await client.query(
      `UPDATE payments SET status = 'PAID', paid_at = NOW() WHERE id = $1`,
      [paymentId]
    );

    await client.query(
      `UPDATE orders SET status = 'PAID' WHERE id = $1`,
      [orderId]
    );

    let activatedMembership = null;
    const creditedTokens = [];

    // 2. Aktivasi / perpanjang membership jika paket memiliki duration_days > 0
    if (durationDays > 0) {
      const activeMemRes = await client.query(
        `
          SELECT id, end_date
          FROM memberships
          WHERE user_id = $1
            AND status IN ('AKTIF', 'AKAN_HABIS')
            AND end_date >= CURRENT_DATE
          ORDER BY end_date DESC
          LIMIT 1
        `,
        [userId]
      );

      let memRes;
      if (activeMemRes.rows.length > 0) {
        memRes = await client.query(
          `
            INSERT INTO memberships (user_id, plan_id, order_id, start_date, end_date, status)
            VALUES ($1, $2, $3, $4::date, ($4::date + $5::int), 'AKTIF')
            RETURNING id, user_id, plan_id, order_id, start_date, end_date, status
          `,
          [userId, planId, orderId, activeMemRes.rows[0].end_date, durationDays]
        );
      } else {
        memRes = await client.query(
          `
            INSERT INTO memberships (user_id, plan_id, order_id, start_date, end_date, status)
            VALUES ($1, $2, $3, CURRENT_DATE, (CURRENT_DATE + $4::int), 'AKTIF')
            RETURNING id, user_id, plan_id, order_id, start_date, end_date, status
          `,
          [userId, planId, orderId, durationDays]
        );
      }
      activatedMembership = memRes.rows[0];

      // Batalkan reminder_logs lama yang masih SCHEDULED milik user ini
      await client.query(
        `
          UPDATE reminder_logs
          SET status = 'CANCELLED'
          WHERE status = 'SCHEDULED'
            AND membership_id IN (SELECT id FROM memberships WHERE user_id = $1)
        `,
        [userId]
      );
    }

    // 3. Tambahkan token GYM_DAILY jika ada
    if (gymDailyTokenAmount > 0) {
      const tokenRes = await client.query(
        `
          INSERT INTO tokens (user_id, token_type, balance, updated_at)
          VALUES ($1, 'GYM_DAILY', $2, NOW())
          ON CONFLICT (user_id, token_type)
          DO UPDATE SET balance = tokens.balance + EXCLUDED.balance, updated_at = NOW()
          RETURNING id, user_id, token_type, balance
        `,
        [userId, gymDailyTokenAmount]
      );
      const token = tokenRes.rows[0];

      await client.query(
        `
          INSERT INTO token_transactions (
            token_id, user_id, order_id, change_amount, balance_after, reason, reference_type, reference_id
          )
          VALUES ($1, $2, $3, $4, $5, 'PURCHASE', 'ORDER', $3)
        `,
        [token.id, userId, orderId, gymDailyTokenAmount, token.balance]
      );

      creditedTokens.push(token);
    }

    // 4. Tambahkan token PT_SESSION jika ada
    if (ptTokenAmount > 0) {
      const tokenRes = await client.query(
        `
          INSERT INTO tokens (user_id, token_type, balance, updated_at)
          VALUES ($1, 'PT_SESSION', $2, NOW())
          ON CONFLICT (user_id, token_type)
          DO UPDATE SET balance = tokens.balance + EXCLUDED.balance, updated_at = NOW()
          RETURNING id, user_id, token_type, balance
        `,
        [userId, ptTokenAmount]
      );
      const token = tokenRes.rows[0];

      await client.query(
        `
          INSERT INTO token_transactions (
            token_id, user_id, order_id, change_amount, balance_after, reason, reference_type, reference_id
          )
          VALUES ($1, $2, $3, $4, $5, 'PURCHASE', 'ORDER', $3)
        `,
        [token.id, userId, orderId, ptTokenAmount, token.balance]
      );

      creditedTokens.push(token);
    }

    await client.query('COMMIT');

    return {
      alreadyProcessed: false,
      membership: activatedMembership,
      tokens: creditedTokens,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};