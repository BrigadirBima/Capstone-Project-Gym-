import { query } from '../../config/database.js';

export const findAllTrainers = async ({ isActive } = {}) => {
  const params = [];
  let whereClause = '';

  if (typeof isActive === 'boolean') {
    params.push(isActive);
    whereClause = `WHERE is_active = $1`;
  }

  const sql = `
    SELECT id, name, phone, is_active
    FROM trainers
    ${whereClause}
    ORDER BY id ASC
  `;
  const { rows } = await query(sql, params);
  return rows;
};

export const findTrainerById = async (id) => {
  const sql = `
    SELECT id, name, phone, is_active
    FROM trainers
    WHERE id = $1
  `;
  const { rows } = await query(sql, [id]);
  return rows[0] || null;
};

export const createTrainer = async ({ name, phone, is_active }) => {
  const sql = `
    INSERT INTO trainers (name, phone, is_active)
    VALUES ($1, $2, $3)
    RETURNING id, name, phone, is_active
  `;
  const { rows } = await query(sql, [name, phone, is_active]);
  return rows[0];
};

export const updateTrainer = async (id, { name, phone, is_active }) => {
  const sql = `
    UPDATE trainers
    SET name = $1, phone = $2, is_active = $3
    WHERE id = $4
    RETURNING id, name, phone, is_active
  `;
  const { rows } = await query(sql, [name, phone, is_active, id]);
  return rows[0] || null;
};

export const deactivateTrainer = async (id) => {
  const sql = `
    UPDATE trainers
    SET is_active = FALSE
    WHERE id = $1
    RETURNING id, name, is_active
  `;
  const { rows } = await query(sql, [id]);
  return rows[0] || null;
};

export const findSchedulesByTrainerId = async (trainerId) => {
  const sql = `
    SELECT id, trainer_id, day_of_week, start_time, end_time, is_active
    FROM trainer_schedules
    WHERE trainer_id = $1
    ORDER BY day_of_week ASC, start_time ASC
  `;
  const { rows } = await query(sql, [trainerId]);
  return rows;
};

export const findScheduleById = async (scheduleId, trainerId) => {
  const sql = `
    SELECT id, trainer_id, day_of_week, start_time, end_time, is_active
    FROM trainer_schedules
    WHERE id = $1 AND trainer_id = $2
  `;
  const { rows } = await query(sql, [scheduleId, trainerId]);
  return rows[0] || null;
};

export const findOverlappingSchedule = async ({
  trainerId,
  dayOfWeek,
  startTime,
  endTime,
  excludeScheduleId = null,
}) => {
  const params = [trainerId, dayOfWeek, startTime, endTime];
  let excludeClause = '';

  if (excludeScheduleId) {
    params.push(excludeScheduleId);
    excludeClause = `AND id <> $5`;
  }

  const sql = `
    SELECT id
    FROM trainer_schedules
    WHERE trainer_id = $1
      AND day_of_week = $2
      AND is_active = TRUE
      AND start_time < $4::time
      AND end_time > $3::time
      ${excludeClause}
    LIMIT 1
  `;
  const { rows } = await query(sql, params);
  return rows[0] || null;
};

export const createSchedule = async (trainerId, { day_of_week, start_time, end_time, is_active }) => {
  const sql = `
    INSERT INTO trainer_schedules (trainer_id, day_of_week, start_time, end_time, is_active)
    VALUES ($1, $2, $3::time, $4::time, $5)
    RETURNING id, trainer_id, day_of_week, start_time, end_time, is_active
  `;
  const { rows } = await query(sql, [trainerId, day_of_week, start_time, end_time, is_active]);
  return rows[0];
};

export const updateSchedule = async (scheduleId, { day_of_week, start_time, end_time, is_active }) => {
  const sql = `
    UPDATE trainer_schedules
    SET day_of_week = $1, start_time = $2::time, end_time = $3::time, is_active = $4
    WHERE id = $5
    RETURNING id, trainer_id, day_of_week, start_time, end_time, is_active
  `;
  const { rows } = await query(sql, [day_of_week, start_time, end_time, is_active, scheduleId]);
  return rows[0] || null;
};

export const deactivateSchedule = async (scheduleId) => {
  const sql = `
    UPDATE trainer_schedules
    SET is_active = FALSE
    WHERE id = $1
    RETURNING id, trainer_id, day_of_week, start_time, end_time, is_active
  `;
  const { rows } = await query(sql, [scheduleId]);
  return rows[0] || null;
};

export const findActiveSchedulesByDay = async (dayOfWeek) => {
  const sql = `
    SELECT
      t.id AS trainer_id,
      t.name AS trainer_name,
      ts.id AS schedule_id,
      ts.day_of_week,
      ts.start_time,
      ts.end_time
    FROM trainers t
    JOIN trainer_schedules ts ON ts.trainer_id = t.id
    WHERE t.is_active = TRUE
      AND ts.is_active = TRUE
      AND ts.day_of_week = $1
    ORDER BY t.id ASC, ts.start_time ASC
  `;
  const { rows } = await query(sql, [dayOfWeek]);
  return rows;
};

export const findBookedSlotsByDate = async (sessionDate) => {
  const sql = `
    SELECT trainer_id, start_time, end_time
    FROM pt_bookings
    WHERE session_date = $1
      AND status = 'BOOKED'
    ORDER BY start_time ASC
  `;
  const { rows } = await query(sql, [sessionDate]);
  return rows;
};