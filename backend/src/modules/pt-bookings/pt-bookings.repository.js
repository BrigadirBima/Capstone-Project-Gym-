import { pool, query } from '../../config/database.js';
import { AppError } from '../../utils/app-error.js';

export const createPtBooking = async ({
  userId,
  trainerId,
  sessionDate,
  startTime,
  endTime,
}) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Validasi tanggal sesi minimal hari ini & end_time > start_time
    const timeCheckRes = await client.query(
      `
        SELECT
          ($1::date < CURRENT_DATE) AS is_past_date,
          ($3::time <= $2::time) AS is_invalid_time,
          EXTRACT(ISODOW FROM $1::date)::int AS day_of_week
      `,
      [sessionDate, startTime, endTime]
    );

    const { is_past_date, is_invalid_time, day_of_week } = timeCheckRes.rows[0];
    if (is_past_date) {
      throw new AppError('Tidak dapat melakukan booking PT untuk tanggal yang sudah lewat', 400);
    }
    if (is_invalid_time) {
      throw new AppError('end_time harus lebih besar dari start_time', 400);
    }

    // 2. Guard 1 (BR-06): Cek akses gym aktif pada session_date (bulanan ATAU harian)
    const [monthlyRes, dailyRes] = await Promise.all([
      client.query(
        `
          SELECT id
          FROM memberships
          WHERE user_id = $1
            AND status IN ('AKTIF', 'AKAN_HABIS')
            AND start_date <= $2::date
            AND end_date >= $2::date
          LIMIT 1
        `,
        [userId, sessionDate]
      ),
      client.query(
        `
          SELECT id
          FROM gym_daily_accesses
          WHERE user_id = $1
            AND access_date = $2::date
            AND status = 'ACTIVE'
          LIMIT 1
        `,
        [userId, sessionDate]
      ),
    ]);

    if (monthlyRes.rows.length === 0 && dailyRes.rows.length === 0) {
      throw new AppError(
        'Anda tidak memiliki akses gym aktif pada tanggal sesi tersebut. Aktifkan membership bulanan atau tukarkan token gym harian terlebih dahulu',
        400
      );
    }

    // 3. Guard 2 (BR-07): Kunci baris trainer & cek jadwal tugas aktif pada hari tersebut
    const trainerRes = await client.query(
      `
        SELECT id, name, phone, is_active
        FROM trainers
        WHERE id = $1
        FOR UPDATE
      `,
      [trainerId]
    );

    const trainer = trainerRes.rows[0];
    if (!trainer || !trainer.is_active) {
      throw new AppError('Trainer tidak ditemukan atau sedang tidak aktif', 404);
    }

    const scheduleRes = await client.query(
      `
        SELECT id, start_time, end_time
        FROM trainer_schedules
        WHERE trainer_id = $1
          AND day_of_week = $2
          AND is_active = TRUE
          AND start_time <= $3::time
          AND end_time >= $4::time
        LIMIT 1
      `,
      [trainerId, day_of_week, startTime, endTime]
    );

    if (scheduleRes.rows.length === 0) {
      throw new AppError(
        'Trainer tidak memiliki jadwal bertugas yang mencakup jam sesi tersebut pada tanggal pilihan Anda',
        400
      );
    }

    // 4. Guard 3 (BR-08): Cek bentrok jam untuk trainer dan user
    const trainerConflictRes = await client.query(
      `
        SELECT id
        FROM pt_bookings
        WHERE trainer_id = $1
          AND session_date = $2::date
          AND status = 'BOOKED'
          AND start_time < $4::time
          AND end_time > $3::time
        LIMIT 1
      `,
      [trainerId, sessionDate, startTime, endTime]
    );

    if (trainerConflictRes.rows.length > 0) {
      throw new AppError('Slot jam tersebut sudah dipesan pada trainer ini', 409);
    }

    const userConflictRes = await client.query(
      `
        SELECT id
        FROM pt_bookings
        WHERE user_id = $1
          AND session_date = $2::date
          AND status = 'BOOKED'
          AND start_time < $4::time
          AND end_time > $3::time
        LIMIT 1
      `,
      [userId, sessionDate, startTime, endTime]
    );

    if (userConflictRes.rows.length > 0) {
      throw new AppError('Anda sudah memiliki booking Private PT lain yang bentrok di jam tersebut', 409);
    }

    // 5. Guard 4: Kunci dompet token PT_SESSION & cek saldo >= 1
    const tokenRes = await client.query(
      `
        SELECT id, user_id, token_type, balance
        FROM tokens
        WHERE user_id = $1 AND token_type = 'PT_SESSION'
        FOR UPDATE
      `,
      [userId]
    );

    const token = tokenRes.rows[0];
    const tokensUsed = 1;
    if (!token || token.balance < tokensUsed) {
      throw new AppError(
        'Saldo token PT_SESSION tidak mencukupi, silakan lakukan top-up token PT terlebih dahulu',
        400
      );
    }

    // 6. Simpan pt_bookings (dilindungi juga oleh partial unique index)
    let booking;
    try {
      const bookingRes = await client.query(
        `
          INSERT INTO pt_bookings (
            user_id, token_id, trainer_id, session_date, start_time, end_time, tokens_used, status
          )
          VALUES ($1, $2, $3, $4::date, $5::time, $6::time, $7, 'BOOKED')
          RETURNING
            id,
            user_id,
            token_id,
            trainer_id,
            TO_CHAR(session_date, 'YYYY-MM-DD') AS session_date,
            TO_CHAR(start_time, 'HH24:MI') AS start_time,
            TO_CHAR(end_time, 'HH24:MI') AS end_time,
            tokens_used,
            status,
            created_at
        `,
        [userId, token.id, trainerId, sessionDate, startTime, endTime, tokensUsed]
      );
      booking = bookingRes.rows[0];
    } catch (err) {
      if (err.code === '23505') {
        throw new AppError('Slot booking Private PT tersebut sudah terisi', 409);
      }
      throw err;
    }

    // 7. Kurangi 1 token PT_SESSION
    const newBalance = token.balance - tokensUsed;
    const updatedTokenRes = await client.query(
      `
        UPDATE tokens
        SET balance = $1, updated_at = NOW()
        WHERE id = $2
        RETURNING id, user_id, token_type, balance, updated_at
      `,
      [newBalance, token.id]
    );

    // 8. Catat mutasi keluar di token_transactions
    const txRes = await client.query(
      `
        INSERT INTO token_transactions (
          token_id, user_id, order_id, change_amount, balance_after, reason, reference_type, reference_id
        )
        VALUES ($1, $2, NULL, $3, $4, 'BOOKING_PT', 'PT_BOOKING', $5)
        RETURNING
          id, token_id, user_id, change_amount, balance_after,
          reason, reference_type, reference_id, created_at
      `,
      [token.id, userId, -tokensUsed, newBalance, booking.id]
    );

    await client.query('COMMIT');

    return {
      booking: {
        ...booking,
        trainer_name: trainer.name,
      },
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

export const findPtBookings = async ({
  userId = null,
  trainerId = null,
  status = null,
  date = null,
  month = null,
} = {}) => {
  const conditions = [];
  const params = [];

  if (userId) {
    params.push(userId);
    conditions.push(`pb.user_id = $${params.length}`);
  }

  if (trainerId) {
    params.push(trainerId);
    conditions.push(`pb.trainer_id = $${params.length}`);
  }

  if (status) {
    params.push(status);
    conditions.push(`pb.status = $${params.length}`);
  }

  if (date) {
    params.push(date);
    conditions.push(`pb.session_date = $${params.length}::date`);
  }

  if (month) {
    params.push(month);
    conditions.push(`TO_CHAR(pb.session_date, 'YYYY-MM') = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `
    SELECT
      pb.id,
      pb.user_id,
      u.name AS user_name,
      u.phone AS user_phone,
      pb.token_id,
      pb.trainer_id,
      t.name AS trainer_name,
      t.phone AS trainer_phone,
      TO_CHAR(pb.session_date, 'YYYY-MM-DD') AS session_date,
      TO_CHAR(pb.start_time, 'HH24:MI') AS start_time,
      TO_CHAR(pb.end_time, 'HH24:MI') AS end_time,
      pb.tokens_used,
      pb.status,
      pb.created_at
    FROM pt_bookings pb
    JOIN users u ON u.id = pb.user_id
    JOIN trainers t ON t.id = pb.trainer_id
    ${whereClause}
    ORDER BY pb.session_date DESC, pb.start_time DESC, pb.id DESC
  `;

  const { rows } = await query(sql, params);
  return rows;
};

export const findPtBookingById = async (bookingId) => {
  const sql = `
    SELECT
      pb.id,
      pb.user_id,
      u.name AS user_name,
      u.phone AS user_phone,
      pb.token_id,
      pb.trainer_id,
      t.name AS trainer_name,
      t.phone AS trainer_phone,
      TO_CHAR(pb.session_date, 'YYYY-MM-DD') AS session_date,
      TO_CHAR(pb.start_time, 'HH24:MI') AS start_time,
      TO_CHAR(pb.end_time, 'HH24:MI') AS end_time,
      pb.tokens_used,
      pb.status,
      pb.created_at
    FROM pt_bookings pb
    JOIN users u ON u.id = pb.user_id
    JOIN trainers t ON t.id = pb.trainer_id
    WHERE pb.id = $1
  `;

  const { rows } = await query(sql, [bookingId]);
  return rows[0] || null;
};

export const cancelPtBookingAndRefund = async ({ bookingId, currentUser }) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Kunci baris booking
    const bookingRes = await client.query(
      `
        SELECT
          id,
          user_id,
          token_id,
          trainer_id,
          TO_CHAR(session_date, 'YYYY-MM-DD') AS session_date,
          TO_CHAR(start_time, 'HH24:MI') AS start_time,
          TO_CHAR(end_time, 'HH24:MI') AS end_time,
          tokens_used,
          status,
          (session_date <= CURRENT_DATE) AS is_today_or_past,
          (session_date < CURRENT_DATE) AS is_past
        FROM pt_bookings
        WHERE id = $1
        FOR UPDATE
      `,
      [bookingId]
    );

    const booking = bookingRes.rows[0];
    if (!booking) {
      throw new AppError('Data booking Private PT tidak ditemukan', 404);
    }

    if (currentUser.role !== 'ADMIN' && booking.user_id !== currentUser.id) {
      throw new AppError('Anda tidak memiliki izin untuk membatalkan booking ini', 403);
    }

    if (booking.status !== 'BOOKED') {
      throw new AppError(`Booking dengan status ${booking.status} tidak dapat dibatalkan`, 400);
    }

    // 2. Aturan batas waktu batal: user maksimal H-1; admin tidak bisa batalkan tanggal lewat
    if (currentUser.role !== 'ADMIN' && booking.is_today_or_past) {
      throw new AppError(
        'Pembatalan booking Private PT hanya dapat dilakukan maksimal H-1 sebelum tanggal sesi',
        400
      );
    }

    if (currentUser.role === 'ADMIN' && booking.is_past) {
      throw new AppError('Tidak dapat membatalkan booking PT untuk tanggal yang sudah lewat', 400);
    }

    // 3. Ubah status menjadi CANCELLED
    const cancelledRes = await client.query(
      `
        UPDATE pt_bookings
        SET status = 'CANCELLED'
        WHERE id = $1
        RETURNING
          id,
          user_id,
          token_id,
          trainer_id,
          TO_CHAR(session_date, 'YYYY-MM-DD') AS session_date,
          TO_CHAR(start_time, 'HH24:MI') AS start_time,
          TO_CHAR(end_time, 'HH24:MI') AS end_time,
          tokens_used,
          status,
          created_at
      `,
      [bookingId]
    );

    // 4. Kunci dompet token & kembalikan +tokens_used token PT_SESSION
    const tokenRes = await client.query(
      `
        SELECT id, user_id, token_type, balance
        FROM tokens
        WHERE id = $1
        FOR UPDATE
      `,
      [booking.token_id]
    );

    const newBalance = tokenRes.rows[0].balance + booking.tokens_used;
    const updatedTokenRes = await client.query(
      `
        UPDATE tokens
        SET balance = $1, updated_at = NOW()
        WHERE id = $2
        RETURNING id, user_id, token_type, balance, updated_at
      `,
      [newBalance, booking.token_id]
    );

    // 5. Catat mutasi refund di token_transactions
    const txRes = await client.query(
      `
        INSERT INTO token_transactions (
          token_id, user_id, order_id, change_amount, balance_after, reason, reference_type, reference_id
        )
        VALUES ($1, $2, NULL, $3, $4, 'REFUND_CANCEL', 'PT_BOOKING', $5)
        RETURNING
          id, token_id, user_id, change_amount, balance_after,
          reason, reference_type, reference_id, created_at
      `,
      [booking.token_id, booking.user_id, booking.tokens_used, newBalance, booking.id]
    );

    await client.query('COMMIT');

    return {
      booking: cancelledRes.rows[0],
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

export const updateBookingFinalStatus = async (bookingId, status) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const bookingRes = await client.query(
      `SELECT id, status FROM pt_bookings WHERE id = $1 FOR UPDATE`,
      [bookingId]
    );

    const booking = bookingRes.rows[0];
    if (!booking) {
      throw new AppError('Data booking Private PT tidak ditemukan', 404);
    }

    if (booking.status !== 'BOOKED') {
      throw new AppError(
        `Hanya booking berstatus BOOKED yang dapat ditandai ${status} (status saat ini: ${booking.status})`,
        400
      );
    }

    const updatedRes = await client.query(
      `
        UPDATE pt_bookings
        SET status = $1
        WHERE id = $2
        RETURNING
          id,
          user_id,
          token_id,
          trainer_id,
          TO_CHAR(session_date, 'YYYY-MM-DD') AS session_date,
          TO_CHAR(start_time, 'HH24:MI') AS start_time,
          TO_CHAR(end_time, 'HH24:MI') AS end_time,
          tokens_used,
          status,
          created_at
      `,
      [status, bookingId]
    );

    await client.query('COMMIT');
    return updatedRes.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};