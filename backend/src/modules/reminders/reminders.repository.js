import { pool, query } from '../../config/database.js';

export const expireOverdueOrdersAndPayments = async () => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const orderRes = await client.query(`
      UPDATE orders
      SET status = 'EXPIRED'
      WHERE status = 'PENDING'
        AND expired_at < NOW()
      RETURNING id
    `);

    const expiredOrderIds = orderRes.rows.map((r) => r.id);
    let expiredPaymentsCount = 0;

    if (expiredOrderIds.length > 0) {
      const paymentRes = await client.query(
        `
          UPDATE payments
          SET status = 'EXPIRED'
          WHERE order_id = ANY($1::int[])
            AND status = 'PENDING'
          RETURNING id
        `,
        [expiredOrderIds]
      );
      expiredPaymentsCount = paymentRes.rowCount;
    }

    await client.query('COMMIT');

    return {
      expired_orders: orderRes.rowCount,
      expired_payments: expiredPaymentsCount,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const syncMembershipStatuses = async (runDate) => {
  const expiredRes = await query(
    `
      UPDATE memberships
      SET status = 'KEDALUWARSA'
      WHERE status IN ('AKTIF', 'AKAN_HABIS')
        AND end_date < $1::date
      RETURNING id
    `,
    [runDate]
  );

  const expiringSoonRes = await query(
    `
      UPDATE memberships
      SET status = 'AKAN_HABIS'
      WHERE status = 'AKTIF'
        AND end_date >= $1::date
        AND (end_date - $1::date) <= 7
      RETURNING id
    `,
    [runDate]
  );

  return {
    marked_expired: expiredRes.rowCount,
    marked_expiring_soon: expiringSoonRes.rowCount,
  };
};

// Query ekstraksi 15 fitur kontrak AI + user_phone (hanya untuk WA lokal, DILARANG dikirim ke AI)
export const extractRetentionTargetsWithFeatures = async (runDate) => {
  const sql = `
    WITH params AS (
      SELECT
        $1::date AS run_date,
        ($1::date + TIME '09:00:00') AS run_ts
    ),
    target_memberships AS (
      SELECT
        m.id AS membership_id,
        m.user_id,
        u.phone AS user_phone,
        m.plan_id,
        m.order_id,
        m.start_date,
        m.end_date,
        (m.end_date - prm.run_date)::int AS days_to_expiry,
        CASE (m.end_date - prm.run_date)::int
          WHEN 7 THEN 'H7'
          WHEN 5 THEN 'H5'
          WHEN 2 THEN 'H2'
          WHEN 0 THEN 'H0'
        END AS reminder_type,
        mp.name AS plan_name,
        mp.category::text AS plan_category,
        mp.price::int AS plan_price,
        mp.pt_token_amount::int AS plan_pt_quota,
        pay.method AS payment_method
      FROM memberships m
      CROSS JOIN params prm
      JOIN users u ON u.id = m.user_id
      JOIN membership_plans mp ON mp.id = m.plan_id
      JOIN payments pay ON pay.order_id = m.order_id
      WHERE m.status IN ('AKTIF', 'AKAN_HABIS')
        AND (m.end_date - prm.run_date)::int IN (0, 2, 5, 7)
        -- BR-10: Skip jika user sudah memperpanjang ke siklus yang lebih baru
        AND NOT EXISTS (
          SELECT 1
          FROM memberships m_next
          WHERE m_next.user_id = m.user_id
            AND m_next.id <> m.id
            AND m_next.status IN ('AKTIF', 'AKAN_HABIS')
            AND m_next.end_date > m.end_date
        )
        -- Anti-duplikat: Skip jika tipe reminder yang sama sudah SENT
        AND NOT EXISTS (
          SELECT 1
          FROM reminder_logs rl
          WHERE rl.membership_id = m.id
            AND rl.type::text = ('H' || (m.end_date - prm.run_date)::int::text)
            AND rl.status = 'SENT'
        )
    ),
    user_cycles AS (
      SELECT
        m.id AS membership_id,
        m.user_id,
        m.start_date,
        m.end_date,
        LAG(m.end_date) OVER (PARTITION BY m.user_id ORDER BY m.start_date, m.id) AS prev_end_date
      FROM memberships m
      WHERE m.status <> 'DIBATALKAN'
    ),
    cycle_gaps AS (
      SELECT
        membership_id,
        user_id,
        start_date,
        CASE
          WHEN prev_end_date IS NOT NULL THEN (start_date - prev_end_date)::float
          ELSE NULL
        END AS prev_gap_days
      FROM user_cycles
    )
    SELECT
      tm.membership_id,
      tm.user_id,
      tm.user_phone,
      'USR-' || LPAD(tm.user_id::text, 4, '0') AS user_ref,
      tm.reminder_type,
      tm.plan_name,
      TO_CHAR(tm.end_date, 'YYYY-MM-DD') AS end_date,
      -- 15 FITUR KONTRAK INPUT AI
      tm.days_to_expiry,
      tm.plan_price,
      tm.plan_pt_quota,
      (
        SELECT COUNT(*)::int
        FROM memberships m2
        WHERE m2.user_id = tm.user_id
          AND m2.status <> 'DIBATALKAN'
          AND (
            m2.start_date < tm.start_date
            OR (m2.start_date = tm.start_date AND m2.id < tm.membership_id)
          )
      ) AS renewal_count,
      COALESCE((
        SELECT SUM(CASE WHEN cg.prev_gap_days > 0 THEN 1 ELSE 0 END)::int
        FROM cycle_gaps cg
        WHERE cg.user_id = tm.user_id
          AND (
            cg.start_date < tm.start_date
            OR (cg.start_date = tm.start_date AND cg.membership_id <= tm.membership_id)
          )
      ), 0) AS previous_late_renewal_count,
      ROUND(COALESCE((
        SELECT AVG(cg.prev_gap_days)::numeric
        FROM cycle_gaps cg
        WHERE cg.user_id = tm.user_id
          AND cg.prev_gap_days IS NOT NULL
          AND (
            cg.start_date < tm.start_date
            OR (cg.start_date = tm.start_date AND cg.membership_id <= tm.membership_id)
          )
      ), 0.0), 2)::float AS avg_renewal_gap_days,
      (
        SELECT COUNT(*)::int
        FROM orders o
        CROSS JOIN params prm
        WHERE o.user_id = tm.user_id
          AND o.status IN ('EXPIRED', 'CANCELLED')
          AND o.created_at <= prm.run_ts
      ) AS failed_or_expired_orders_count,
      (
        SELECT COUNT(*)::int
        FROM orders o
        CROSS JOIN params prm
        JOIN membership_plans mp2 ON mp2.id = o.plan_id
        WHERE o.user_id = tm.user_id
          AND o.status = 'PAID'
          AND mp2.category = 'PT_TOPUP'
          AND o.created_at <= prm.run_ts
      ) AS pt_topup_count,
      (
        SELECT COUNT(*)::int
        FROM pt_bookings pb
        CROSS JOIN params prm
        WHERE pb.user_id = tm.user_id
          AND pb.status = 'COMPLETED'
          AND pb.session_date >= tm.start_date
          AND pb.session_date < prm.run_date
      ) AS pt_sessions_completed_cycle,
      (
        SELECT COUNT(*)::int
        FROM pt_bookings pb
        CROSS JOIN params prm
        WHERE pb.user_id = tm.user_id
          AND (
            (pb.status = 'NO_SHOW' AND pb.session_date < prm.run_date)
            OR (pb.status = 'CANCELLED' AND pb.created_at <= prm.run_ts)
          )
      ) AS pt_noshow_or_cancel_count,
      ROUND(COALESCE(
        (
          SELECT COUNT(*)::numeric
          FROM pt_bookings pb
          CROSS JOIN params prm
          WHERE pb.user_id = tm.user_id
            AND (
              (pb.status = 'NO_SHOW' AND pb.session_date < prm.run_date)
              OR (pb.status = 'CANCELLED' AND pb.created_at <= prm.run_ts)
            )
        )
        / NULLIF((
          SELECT COUNT(*)::numeric
          FROM pt_bookings pb
          CROSS JOIN params prm
          WHERE pb.user_id = tm.user_id
            AND (
              (pb.status IN ('COMPLETED', 'NO_SHOW') AND pb.session_date < prm.run_date)
              OR (pb.status = 'CANCELLED' AND pb.created_at <= prm.run_ts)
            )
        ), 0),
        0.0
      ), 4)::float AS pt_noshow_or_cancel_rate,
      COALESCE((
        SELECT t.balance::int
        FROM tokens t
        WHERE t.user_id = tm.user_id
          AND t.token_type = 'PT_SESSION'
      ), 0) AS remaining_pt_tokens,
      (
        SELECT COUNT(*)::int
        FROM gym_daily_accesses g
        CROSS JOIN params prm
        WHERE g.user_id = tm.user_id
          AND g.status = 'ACTIVE'
          AND g.access_date < prm.run_date
      ) AS past_gym_daily_count,
      tm.plan_category,
      tm.payment_method
    FROM target_memberships tm
    ORDER BY tm.days_to_expiry ASC, tm.membership_id ASC
  `;

  const { rows } = await query(sql, [runDate]);
  return rows;
};

export const insertRiskPrediction = async ({ membershipId, riskLevel, score, predictedAt = null }) => {
  const sql = `
    INSERT INTO risk_predictions (membership_id, risk_level, score, predicted_at)
    VALUES ($1, $2::risk_level_enum, $3, COALESCE($4::timestamptz, CURRENT_TIMESTAMP))
    RETURNING id, membership_id, risk_level, score, predicted_at
  `;
  const { rows } = await query(sql, [membershipId, riskLevel, score, predictedAt]);
  return rows[0];
};

// Patuh chk_reminder_sent_at: sent_at terisi HANYA jika status = 'SENT'
export const insertReminderLog = async ({ membershipId, type, message, status, scheduledAt }) => {
  const sql = `
    INSERT INTO reminder_logs (membership_id, type, message, status, scheduled_at, sent_at)
    VALUES (
      $1,
      $2::reminder_type_enum,
      $3,
      $4::reminder_status_enum,
      $5::timestamptz,
      CASE WHEN $4 = 'SENT' THEN CURRENT_TIMESTAMP ELSE NULL END
    )
    RETURNING id, membership_id, type, status, scheduled_at, sent_at
  `;
  const { rows } = await query(sql, [membershipId, type, message, status, scheduledAt]);
  return rows[0];
};

export const findUpcomingPtBookingsForReminder = async (runDate) => {
  const sql = `
    SELECT
      pb.id AS booking_id,
      pb.user_id,
      u.phone AS user_phone,
      'USR-' || LPAD(pb.user_id::text, 4, '0') AS user_ref,
      TO_CHAR(pb.session_date, 'YYYY-MM-DD') AS session_date,
      TO_CHAR(pb.start_time, 'HH24:MI') AS start_time,
      TO_CHAR(pb.end_time, 'HH24:MI') AS end_time,
      m_latest.id AS membership_id
    FROM pt_bookings pb
    JOIN users u ON u.id = pb.user_id
    LEFT JOIN LATERAL (
      SELECT m.id
      FROM memberships m
      WHERE m.user_id = pb.user_id
      ORDER BY m.end_date DESC, m.id DESC
      LIMIT 1
    ) m_latest ON TRUE
    WHERE pb.status = 'BOOKED'
      AND pb.session_date = ($1::date + INTERVAL '1 day')::date
      AND NOT EXISTS (
        SELECT 1
        FROM reminder_logs rl
        WHERE rl.membership_id = m_latest.id
          AND rl.type = 'PT_SESSION'
          AND rl.status = 'SENT'
          AND rl.scheduled_at::date = $1::date
          AND rl.message LIKE '%' || TO_CHAR(pb.start_time, 'HH24:MI') || '%'
      )
    ORDER BY pb.start_time ASC, pb.id ASC
  `;

  const { rows } = await query(sql, [runDate]);
  return rows;
};

export const findReminderLogs = async ({ status = null, type = null, membershipId = null, limit = 50 } = {}) => {
  const conditions = [];
  const params = [];

  if (status) {
    params.push(status);
    conditions.push(`rl.status = $${params.length}::reminder_status_enum`);
  }
  if (type) {
    params.push(type);
    conditions.push(`rl.type = $${params.length}::reminder_type_enum`);
  }
  if (membershipId) {
    params.push(membershipId);
    conditions.push(`rl.membership_id = $${params.length}`);
  }

  params.push(limit);
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const sql = `
    SELECT
      rl.id,
      rl.membership_id,
      m.user_id,
      'USR-' || LPAD(m.user_id::text, 4, '0') AS user_ref,
      u.name AS user_name,
      u.phone AS user_phone,
      rl.type,
      rl.message,
      rl.status,
      rl.scheduled_at,
      rl.sent_at
    FROM reminder_logs rl
    JOIN memberships m ON m.id = rl.membership_id
    JOIN users u ON u.id = m.user_id
    ${whereClause}
    ORDER BY rl.id DESC
    LIMIT $${params.length}
  `;

  const { rows } = await query(sql, params);
  return rows;
};

export const findRiskPredictions = async ({ riskLevel = null, membershipId = null, limit = 50 } = {}) => {
  const conditions = [];
  const params = [];

  if (riskLevel) {
    params.push(riskLevel);
    conditions.push(`rp.risk_level = $${params.length}::risk_level_enum`);
  }
  if (membershipId) {
    params.push(membershipId);
    conditions.push(`rp.membership_id = $${params.length}`);
  }

  params.push(limit);
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const sql = `
    SELECT
      rp.id,
      rp.membership_id,
      m.user_id,
      'USR-' || LPAD(m.user_id::text, 4, '0') AS user_ref,
      u.name AS user_name,
      u.phone AS user_phone,
      mp.name AS plan_name,
      TO_CHAR(m.end_date, 'YYYY-MM-DD') AS end_date,
      m.status AS membership_status,
      rp.risk_level,
      rp.score,
      rp.predicted_at
    FROM risk_predictions rp
    JOIN memberships m ON m.id = rp.membership_id
    JOIN users u ON u.id = m.user_id
    JOIN membership_plans mp ON mp.id = m.plan_id
    ${whereClause}
    ORDER BY rp.predicted_at DESC, rp.id DESC
    LIMIT $${params.length}
  `;

  const { rows } = await query(sql, params);
  return rows;
};