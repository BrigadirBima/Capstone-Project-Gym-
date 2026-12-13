import { query } from '../../config/database.js';

export const findAllPlans = async ({ category, isActive } = {}) => {
  const conditions = [];
  const params = [];

  if (category) {
    params.push(category);
    conditions.push(`category = $${params.length}`);
  }

  if (typeof isActive === 'boolean') {
    params.push(isActive);
    conditions.push(`is_active = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `
    SELECT id, name, category, duration_days, gym_daily_token_amount, pt_token_amount, price, is_active
    FROM membership_plans
    ${whereClause}
    ORDER BY category ASC, price ASC, id ASC
  `;

  const { rows } = await query(sql, params);
  return rows;
};

export const findPlanById = async (id) => {
  const sql = `
    SELECT id, name, category, duration_days, gym_daily_token_amount, pt_token_amount, price, is_active
    FROM membership_plans
    WHERE id = $1
  `;
  const { rows } = await query(sql, [id]);
  return rows[0] || null;
};

export const createPlan = async (data) => {
  const sql = `
    INSERT INTO membership_plans
      (name, category, duration_days, gym_daily_token_amount, pt_token_amount, price, is_active)
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING id, name, category, duration_days, gym_daily_token_amount, pt_token_amount, price, is_active
  `;
  const params = [
    data.name,
    data.category,
    data.duration_days,
    data.gym_daily_token_amount,
    data.pt_token_amount,
    data.price,
    data.is_active,
  ];
  const { rows } = await query(sql, params);
  return rows[0];
};

export const updatePlan = async (id, data) => {
  const sql = `
    UPDATE membership_plans
    SET
      name = $1,
      category = $2,
      duration_days = $3,
      gym_daily_token_amount = $4,
      pt_token_amount = $5,
      price = $6,
      is_active = $7
    WHERE id = $8
    RETURNING id, name, category, duration_days, gym_daily_token_amount, pt_token_amount, price, is_active
  `;
  const params = [
    data.name,
    data.category,
    data.duration_days,
    data.gym_daily_token_amount,
    data.pt_token_amount,
    data.price,
    data.is_active,
    id,
  ];
  const { rows } = await query(sql, params);
  return rows[0] || null;
};

export const deactivatePlan = async (id) => {
  const sql = `
    UPDATE membership_plans
    SET is_active = FALSE
    WHERE id = $1
    RETURNING id, name, category, is_active
  `;
  const { rows } = await query(sql, [id]);
  return rows[0] || null;
};