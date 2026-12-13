import { query } from '../../config/database.js';

export const getDashboardSummary = async (monthStr) => {
  const [
    usersRes,
    membershipsRes,
    revenueRes,
    riskRes,
    remindersRes,
    todayOpsRes,
  ] = await Promise.all([
    query(`
      SELECT
        COUNT(*) FILTER (WHERE role = 'USER')::int AS total_members,
        COUNT(*) FILTER (WHERE role = 'USER' AND is_active = TRUE)::int AS active_members,
        COUNT(*) FILTER (WHERE role = 'ADMIN')::int AS total_admins
      FROM users
    `),
    query(`
      SELECT
        COUNT(*) FILTER (WHERE status = 'AKTIF')::int AS aktif,
        COUNT(*) FILTER (WHERE status = 'AKAN_HABIS')::int AS akan_habis,
        COUNT(*) FILTER (WHERE status = 'KEDALUWARSA')::int AS kedaluwarsa,
        COUNT(*) FILTER (WHERE status = 'DIBATALKAN')::int AS dibatalkan
      FROM memberships
    `),
    query(
      `
        SELECT
          COUNT(*) FILTER (WHERE o.status = 'PAID')::int AS total_paid_orders,
          COUNT(*) FILTER (WHERE o.status = 'PENDING')::int AS pending_orders,
          COALESCE(SUM(o.total_amount) FILTER (WHERE o.status = 'PAID'), 0)::numeric(14,2) AS total_revenue,
          COUNT(*) FILTER (
            WHERE o.status = 'PAID'
              AND TO_CHAR(COALESCE(p.paid_at, o.created_at) AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM') = $1
          )::int AS monthly_paid_orders,
          COALESCE(SUM(o.total_amount) FILTER (
            WHERE o.status = 'PAID'
              AND TO_CHAR(COALESCE(p.paid_at, o.created_at) AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM') = $1
          ), 0)::numeric(14,2) AS monthly_revenue
        FROM orders o
        LEFT JOIN payments p ON p.order_id = o.id
      `,
      [monthStr]
    ),
    query(`
      WITH latest_risk AS (
        SELECT DISTINCT ON (rp.membership_id)
          rp.membership_id,
          rp.risk_level
        FROM risk_predictions rp
        JOIN memberships m ON m.id = rp.membership_id
        WHERE m.status IN ('AKTIF', 'AKAN_HABIS')
        ORDER BY rp.membership_id, rp.predicted_at DESC, rp.id DESC
      )
      SELECT
        COUNT(*) FILTER (WHERE risk_level = 'TINGGI')::int AS tinggi,
        COUNT(*) FILTER (WHERE risk_level = 'SEDANG')::int AS sedang,
        COUNT(*) FILTER (WHERE risk_level = 'RENDAH')::int AS rendah,
        COUNT(*)::int AS total_assessed
      FROM latest_risk
    `),
    query(`
      SELECT
        COUNT(*) FILTER (WHERE status = 'SENT')::int AS sent,
        COUNT(*) FILTER (WHERE status = 'FAILED')::int AS failed,
        COUNT(*) FILTER (WHERE status = 'SCHEDULED')::int AS scheduled,
        COUNT(*) FILTER (WHERE status = 'CANCELLED')::int AS cancelled
      FROM reminder_logs
    `),
    query(`
      SELECT
        (SELECT COUNT(*)::int FROM pt_bookings WHERE session_date = CURRENT_DATE AND status = 'BOOKED') AS pt_sessions_today,
        (SELECT COUNT(*)::int FROM gym_daily_accesses WHERE access_date = CURRENT_DATE AND status = 'ACTIVE') AS gym_daily_visits_today,
        (SELECT COUNT(*)::int FROM trainers WHERE is_active = TRUE) AS active_trainers
    `),
  ]);

  const rev = revenueRes.rows[0];

  return {
    period_month: monthStr,
    users: usersRes.rows[0],
    memberships: membershipsRes.rows[0],
    transactions: {
      total_paid_orders: rev.total_paid_orders,
      pending_orders: rev.pending_orders,
      total_revenue: Number(rev.total_revenue),
      monthly_paid_orders: rev.monthly_paid_orders,
      monthly_revenue: Number(rev.monthly_revenue),
    },
    ai_risk_active_members: riskRes.rows[0],
    reminders: remindersRes.rows[0],
    today_operations: todayOpsRes.rows[0],
  };
};

export const findRiskMonitorList = async ({ riskLevel = null, membershipStatus = null, limit = 50 } = {}) => {
  const conditions = [];
  const params = [];

  if (riskLevel) {
    params.push(riskLevel);
    conditions.push(`lr.risk_level = $${params.length}::risk_level_enum`);
  }

  if (membershipStatus) {
    params.push(membershipStatus);
    conditions.push(`m.status = $${params.length}::membership_status_enum`);
  } else {
    conditions.push(`m.status IN ('AKTIF', 'AKAN_HABIS')`);
  }

  params.push(limit);
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const sql = `
    WITH latest_risk AS (
      SELECT DISTINCT ON (membership_id)
        id,
        membership_id,
        risk_level,
        score,
        predicted_at
      FROM risk_predictions
      ORDER BY membership_id, predicted_at DESC, id DESC
    ),
    latest_reminder AS (
      SELECT DISTINCT ON (membership_id)
        membership_id,
        type AS last_reminder_type,
        status AS last_reminder_status,
        sent_at AS last_reminder_sent_at
      FROM reminder_logs
      ORDER BY membership_id, id DESC
    )
    SELECT
      m.id AS membership_id,
      m.user_id,
      'USR-' || LPAD(m.user_id::text, 4, '0') AS user_ref,
      u.name AS user_name,
      u.phone AS user_phone,
      mp.name AS plan_name,
      mp.category AS plan_category,
      TO_CHAR(m.start_date, 'YYYY-MM-DD') AS start_date,
      TO_CHAR(m.end_date, 'YYYY-MM-DD') AS end_date,
      (m.end_date - CURRENT_DATE)::int AS days_to_expiry,
      m.status AS membership_status,
      lr.risk_level,
      lr.score,
      lr.predicted_at,
      lrem.last_reminder_type,
      lrem.last_reminder_status,
      lrem.last_reminder_sent_at
    FROM latest_risk lr
    JOIN memberships m ON m.id = lr.membership_id
    JOIN users u ON u.id = m.user_id
    JOIN membership_plans mp ON mp.id = m.plan_id
    LEFT JOIN latest_reminder lrem ON lrem.membership_id = m.id
    ${whereClause}
    ORDER BY lr.score DESC, m.end_date ASC
    LIMIT $${params.length}
  `;

  const { rows } = await query(sql, params);
  return rows;
};

export const findUsers = async ({ role = null, isActive = null, search = null, limit = 50, offset = 0 } = {}) => {
  const conditions = [];
  const params = [];

  if (role) {
    params.push(role);
    conditions.push(`u.role = $${params.length}::user_role_enum`);
  }

  if (typeof isActive === 'boolean') {
    params.push(isActive);
    conditions.push(`u.is_active = $${params.length}`);
  }

  if (search) {
    params.push(`%${search}%`);
    conditions.push(`(u.name ILIKE $${params.length} OR u.phone ILIKE $${params.length})`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  params.push(limit, offset);

  const sql = `
    SELECT
      u.id,
      'USR-' || LPAD(u.id::text, 4, '0') AS user_ref,
      u.name,
      u.phone,
      u.role,
      u.is_active,
      u.created_at,
      am.status AS active_membership_status,
      TO_CHAR(am.end_date, 'YYYY-MM-DD') AS active_membership_end_date,
      COALESCE(tg.balance, 0)::int AS gym_daily_tokens,
      COALESCE(tp.balance, 0)::int AS pt_session_tokens
    FROM users u
    LEFT JOIN LATERAL (
      SELECT status, end_date
      FROM memberships
      WHERE user_id = u.id
      ORDER BY end_date DESC, id DESC
      LIMIT 1
    ) am ON TRUE
    LEFT JOIN tokens tg ON tg.user_id = u.id AND tg.token_type = 'GYM_DAILY'
    LEFT JOIN tokens tp ON tp.user_id = u.id AND tp.token_type = 'PT_SESSION'
    ${whereClause}
    ORDER BY u.id DESC
    LIMIT $${params.length - 1} OFFSET $${params.length}
  `;

  const { rows } = await query(sql, params);
  return rows;
};

export const findUserDetailById = async (userId) => {
  const userRes = await query(
    `
      SELECT
        id,
        'USR-' || LPAD(id::text, 4, '0') AS user_ref,
        name,
        phone,
        role,
        is_active,
        created_at
      FROM users
      WHERE id = $1
    `,
    [userId]
  );

  if (userRes.rows.length === 0) return null;

  const [tokensRes, membershipsRes, ordersRes] = await Promise.all([
    query(
      `SELECT id, token_type, balance, updated_at FROM tokens WHERE user_id = $1 ORDER BY token_type ASC`,
      [userId]
    ),
    query(
      `
        SELECT
          m.id,
          mp.name AS plan_name,
          mp.category AS plan_category,
          TO_CHAR(m.start_date, 'YYYY-MM-DD') AS start_date,
          TO_CHAR(m.end_date, 'YYYY-MM-DD') AS end_date,
          m.status
        FROM memberships m
        JOIN membership_plans mp ON mp.id = m.plan_id
        WHERE m.user_id = $1
        ORDER BY m.end_date DESC, m.id DESC
        LIMIT 10
      `,
      [userId]
    ),
    query(
      `
        SELECT
          o.id,
          mp.name AS plan_name,
          o.total_amount,
          o.status,
          p.method,
          p.status AS payment_status,
          p.paid_at,
          o.created_at
        FROM orders o
        JOIN membership_plans mp ON mp.id = o.plan_id
        LEFT JOIN payments p ON p.order_id = o.id
        WHERE o.user_id = $1
        ORDER BY o.id DESC
        LIMIT 10
      `,
      [userId]
    ),
  ]);

  return {
    ...userRes.rows[0],
    tokens: tokensRes.rows,
    recent_memberships: membershipsRes.rows,
    recent_orders: ordersRes.rows,
  };
};

export const updateUserActiveStatus = async (userId, isActive) => {
  const sql = `
    UPDATE users
    SET is_active = $1
    WHERE id = $2
    RETURNING id, name, phone, role, is_active, created_at
  `;
  const { rows } = await query(sql, [isActive, userId]);
  return rows[0] || null;
};

export const findWebhookLogs = async ({ signatureValid = null, gatewayRef = null, limit = 50 } = {}) => {
  const conditions = [];
  const params = [];

  if (typeof signatureValid === 'boolean') {
    params.push(signatureValid);
    conditions.push(`wl.signature_valid = $${params.length}`);
  }

  if (gatewayRef) {
    params.push(`%${gatewayRef}%`);
    conditions.push(`p.gateway_ref ILIKE $${params.length}`);
  }

  params.push(limit);
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const sql = `
    SELECT
      wl.id,
      wl.payment_id,
      p.order_id,
      p.gateway_ref,
      p.method,
      p.amount,
      p.status AS payment_status,
      o.status AS order_status,
      wl.signature_valid,
      wl.payload,
      wl.received_at
    FROM payment_webhook_logs wl
    JOIN payments p ON p.id = wl.payment_id
    JOIN orders o ON o.id = p.order_id
    ${whereClause}
    ORDER BY wl.id DESC
    LIMIT $${params.length}
  `;

  const { rows } = await query(sql, params);
  return rows;
};