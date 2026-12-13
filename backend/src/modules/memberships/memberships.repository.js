import { query } from '../../config/database.js';

export const findMemberships = async ({ userId = null, status = null } = {}) => {
  const conditions = [];
  const params = [];

  if (userId) {
    params.push(userId);
    conditions.push(`m.user_id = $${params.length}`);
  }

  if (status) {
    params.push(status);
    conditions.push(`m.status = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `
    SELECT
      m.id,
      m.user_id,
      u.name AS user_name,
      u.phone AS user_phone,
      m.plan_id,
      mp.name AS plan_name,
      mp.category AS plan_category,
      m.order_id,
      TO_CHAR(m.start_date, 'YYYY-MM-DD') AS start_date,
      TO_CHAR(m.end_date, 'YYYY-MM-DD') AS end_date,
      GREATEST((m.end_date - CURRENT_DATE)::int, 0) AS days_remaining,
      m.status
    FROM memberships m
    JOIN users u ON u.id = m.user_id
    JOIN membership_plans mp ON mp.id = m.plan_id
    ${whereClause}
    ORDER BY m.end_date DESC, m.id DESC
  `;

  const { rows } = await query(sql, params);
  return rows;
};

export const findActiveMembershipByUserId = async (userId) => {
  const sql = `
    SELECT
      m.id,
      m.user_id,
      m.plan_id,
      mp.name AS plan_name,
      mp.category AS plan_category,
      m.order_id,
      TO_CHAR(m.start_date, 'YYYY-MM-DD') AS start_date,
      TO_CHAR(m.end_date, 'YYYY-MM-DD') AS end_date,
      GREATEST((m.end_date - CURRENT_DATE)::int, 0) AS days_remaining,
      m.status
    FROM memberships m
    JOIN membership_plans mp ON mp.id = m.plan_id
    WHERE m.user_id = $1
      AND m.status IN ('AKTIF', 'AKAN_HABIS')
      AND m.end_date >= CURRENT_DATE
    ORDER BY m.end_date DESC, m.id DESC
    LIMIT 1
  `;

  const { rows } = await query(sql, [userId]);
  return rows[0] || null;
};

export const findMembershipById = async (membershipId) => {
  const sql = `
    SELECT
      m.id,
      m.user_id,
      u.name AS user_name,
      u.phone AS user_phone,
      m.plan_id,
      mp.name AS plan_name,
      mp.category AS plan_category,
      mp.duration_days,
      m.order_id,
      TO_CHAR(m.start_date, 'YYYY-MM-DD') AS start_date,
      TO_CHAR(m.end_date, 'YYYY-MM-DD') AS end_date,
      GREATEST((m.end_date - CURRENT_DATE)::int, 0) AS days_remaining,
      m.status
    FROM memberships m
    JOIN users u ON u.id = m.user_id
    JOIN membership_plans mp ON mp.id = m.plan_id
    WHERE m.id = $1
  `;

  const { rows } = await query(sql, [membershipId]);
  return rows[0] || null;
};

export const updateMembershipStatus = async (membershipId, status) => {
  const sql = `
    UPDATE memberships
    SET status = $1
    WHERE id = $2
    RETURNING
      id,
      user_id,
      plan_id,
      order_id,
      TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date,
      TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date,
      status
  `;

  const { rows } = await query(sql, [status, membershipId]);
  return rows[0] || null;
};