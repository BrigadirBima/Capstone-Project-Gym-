import { pool, query } from '../../config/database.js';

export const findActivePlanById = async (planId) => {
  const sql = `
    SELECT id, name, category, duration_days, gym_daily_token_amount, pt_token_amount, price, is_active
    FROM membership_plans
    WHERE id = $1 AND is_active = TRUE
  `;
  const { rows } = await query(sql, [planId]);
  return rows[0] || null;
};

export const findUserSummaryById = async (userId) => {
  const sql = `
    SELECT id, name, phone
    FROM users
    WHERE id = $1 AND is_active = TRUE
  `;
  const { rows } = await query(sql, [userId]);
  return rows[0] || null;
};

export const createOrderWithPayment = async ({
  userId,
  planId,
  totalAmount,
  expiredAt,
  gatewayRef,
  method,
}) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const orderRes = await client.query(
      `
        INSERT INTO orders (user_id, plan_id, total_amount, status, expired_at)
        VALUES ($1, $2, $3, 'PENDING', $4)
        RETURNING id, user_id, plan_id, total_amount, status, expired_at, created_at
      `,
      [userId, planId, totalAmount, expiredAt]
    );
    const order = orderRes.rows[0];

    const paymentRes = await client.query(
      `
        INSERT INTO payments (order_id, gateway_ref, method, amount, status)
        VALUES ($1, $2, $3, $4, 'PENDING')
        RETURNING id, order_id, gateway_ref, method, amount, status, paid_at
      `,
      [order.id, gatewayRef, method, totalAmount]
    );
    const payment = paymentRes.rows[0];

    await client.query('COMMIT');
    return { order, payment };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const findOrders = async ({ userId = null, status = null } = {}) => {
  const conditions = [];
  const params = [];

  if (userId) {
    params.push(userId);
    conditions.push(`o.user_id = $${params.length}`);
  }

  if (status) {
    params.push(status);
    conditions.push(`o.status = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `
    SELECT
      o.id,
      o.user_id,
      u.name AS user_name,
      o.plan_id,
      mp.name AS plan_name,
      mp.category AS plan_category,
      o.total_amount,
      o.status,
      o.expired_at,
      o.created_at,
      p.id AS payment_id,
      p.gateway_ref,
      p.method AS payment_method,
      p.status AS payment_status,
      p.paid_at
    FROM orders o
    JOIN users u ON u.id = o.user_id
    JOIN membership_plans mp ON mp.id = o.plan_id
    LEFT JOIN payments p ON p.order_id = o.id
    ${whereClause}
    ORDER BY o.created_at DESC, o.id DESC
  `;
  const { rows } = await query(sql, params);
  return rows;
};

export const findOrderById = async (orderId) => {
  const sql = `
    SELECT
      o.id,
      o.user_id,
      u.name AS user_name,
      o.plan_id,
      mp.name AS plan_name,
      mp.category AS plan_category,
      mp.duration_days,
      mp.gym_daily_token_amount,
      mp.pt_token_amount,
      o.total_amount,
      o.status,
      o.expired_at,
      o.created_at,
      p.id AS payment_id,
      p.gateway_ref,
      p.method AS payment_method,
      p.amount AS payment_amount,
      p.status AS payment_status,
      p.paid_at
    FROM orders o
    JOIN users u ON u.id = o.user_id
    JOIN membership_plans mp ON mp.id = o.plan_id
    LEFT JOIN payments p ON p.order_id = o.id
    WHERE o.id = $1
  `;
  const { rows } = await query(sql, [orderId]);
  return rows[0] || null;
};

export const cancelPendingOrder = async (orderId) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const orderRes = await client.query(
      `
        UPDATE orders
        SET status = 'CANCELLED'
        WHERE id = $1 AND status = 'PENDING'
        RETURNING id, user_id, plan_id, total_amount, status, expired_at, created_at
      `,
      [orderId]
    );

    if (orderRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return null;
    }

    const paymentRes = await client.query(
      `
        UPDATE payments
        SET status = 'FAILED'
        WHERE order_id = $1 AND status = 'PENDING'
        RETURNING id, gateway_ref, method, status
      `,
      [orderId]
    );

    await client.query('COMMIT');
    return {
      ...orderRes.rows[0],
      payment: paymentRes.rows[0] || null,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};