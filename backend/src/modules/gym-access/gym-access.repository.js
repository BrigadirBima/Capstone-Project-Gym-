import { pool, query } from '../../config/database.js';
import { AppError } from '../../utils/app-error.js';

export const redeemDailyAccess = async ({ userId, accessDate }) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Pastikan tanggal kunjungan minimal hari ini (berdasarkan tanggal server DB)
    const dateCheckRes = await client.query(
      `SELECT ($1::date < CURRENT_DATE) AS is_past`,
      [accessDate]
    );
    if (dateCheckRes.rows[0].is_past) {
      throw new AppError('Tidak dapat menukarkan token untuk tanggal yang sudah lewat', 400);
    }

    // 2. Cek apakah tanggal tersebut sudah tercakup oleh membership bulanan aktif
    const monthlyRes = await client.query(
      `
        SELECT id, TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date, TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date
        FROM memberships
        WHERE user_id = $1
          AND status IN ('AKTIF', 'AKAN_HABIS')
          AND start_date <= $2::date
          AND end_date >= $2::date
        LIMIT 1
      `,
      [userId, accessDate]
    );
    if (monthlyRes.rows.length > 0) {
      throw new AppError(
        'Anda sudah memiliki membership bulanan aktif pada tanggal tersebut, tidak perlu menukarkan token harian',
        400
      );
    }

    // 3. Kunci baris dompet token GYM_DAILY agar aman dari race condition
    const tokenRes = await client.query(
      `
        SELECT id, user_id, token_type, balance
        FROM tokens
        WHERE user_id = $1 AND token_type = 'GYM_DAILY'
        FOR UPDATE
      `,
      [userId]
    );

    const token = tokenRes.rows[0];
    if (!token || token.balance < 1) {
      throw new AppError(
        'Saldo token GYM_DAILY tidak mencukupi, silakan beli paket Gym Harian terlebih dahulu',
        400
      );
    }

    // 4. Catat jadwal akses gym harian (dilindungi partial unique index uq_gym_daily_active_user_date)
    let access;
    try {
      const accessRes = await client.query(
        `
          INSERT INTO gym_daily_accesses (user_id, token_id, access_date, status)
          VALUES ($1, $2, $3::date, 'ACTIVE')
          RETURNING
            id,
            user_id,
            token_id,
            TO_CHAR(access_date, 'YYYY-MM-DD') AS access_date,
            status,
            created_at
        `,
        [userId, token.id, accessDate]
      );
      access = accessRes.rows[0];
    } catch (err) {
      if (err.code === '23505') {
        throw new AppError('Anda sudah menukarkan token gym harian untuk tanggal tersebut', 409);
      }
      throw err;
    }

    // 5. Kurangi saldo 1 token GYM_DAILY
    const newBalance = token.balance - 1;
    const updatedTokenRes = await client.query(
      `
        UPDATE tokens
        SET balance = $1, updated_at = NOW()
        WHERE id = $2
        RETURNING id, user_id, token_type, balance, updated_at
      `,
      [newBalance, token.id]
    );

    // 6. Catat mutasi keluar pada token_transactions
    const txRes = await client.query(
      `
        INSERT INTO token_transactions (
          token_id, user_id, order_id, change_amount, balance_after, reason, reference_type, reference_id
        )
        VALUES ($1, $2, NULL, -1, $3, 'REDEEM_GYM_DAILY', 'GYM_DAILY_ACCESS', $4)
        RETURNING
          id, token_id, user_id, change_amount, balance_after,
          reason, reference_type, reference_id, created_at
      `,
      [token.id, userId, newBalance, access.id]
    );

    await client.query('COMMIT');

    return {
      access,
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

export const findDailyAccesses = async ({
  userId = null,
  status = null,
  date = null,
  month = null,
} = {}) => {
  const conditions = [];
  const params = [];

  if (userId) {
    params.push(userId);
    conditions.push(`gda.user_id = $${params.length}`);
  }

  if (status) {
    params.push(status);
    conditions.push(`gda.status = $${params.length}`);
  }

  if (date) {
    params.push(date);
    conditions.push(`gda.access_date = $${params.length}::date`);
  }

  if (month) {
    params.push(month);
    conditions.push(`TO_CHAR(gda.access_date, 'YYYY-MM') = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `
    SELECT
      gda.id,
      gda.user_id,
      u.name AS user_name,
      u.phone AS user_phone,
      gda.token_id,
      TO_CHAR(gda.access_date, 'YYYY-MM-DD') AS access_date,
      gda.status,
      gda.created_at
    FROM gym_daily_accesses gda
    JOIN users u ON u.id = gda.user_id
    ${whereClause}
    ORDER BY gda.access_date DESC, gda.id DESC
  `;

  const { rows } = await query(sql, params);
  return rows;
};

export const checkUserGymAccessOnDate = async (userId, date) => {
  const [monthlyRes, dailyRes] = await Promise.all([
    query(
      `
        SELECT
          m.id,
          m.plan_id,
          mp.name AS plan_name,
          TO_CHAR(m.start_date, 'YYYY-MM-DD') AS start_date,
          TO_CHAR(m.end_date, 'YYYY-MM-DD') AS end_date,
          m.status
        FROM memberships m
        JOIN membership_plans mp ON mp.id = m.plan_id
        WHERE m.user_id = $1
          AND m.status IN ('AKTIF', 'AKAN_HABIS')
          AND m.start_date <= $2::date
          AND m.end_date >= $2::date
        ORDER BY m.end_date DESC
        LIMIT 1
      `,
      [userId, date]
    ),
    query(
      `
        SELECT
          id,
          token_id,
          TO_CHAR(access_date, 'YYYY-MM-DD') AS access_date,
          status,
          created_at
        FROM gym_daily_accesses
        WHERE user_id = $1
          AND access_date = $2::date
          AND status = 'ACTIVE'
        LIMIT 1
      `,
      [userId, date]
    ),
  ]);

  return {
    membership: monthlyRes.rows[0] || null,
    dailyAccess: dailyRes.rows[0] || null,
  };
};

export const cancelDailyAccessAndRefund = async ({ accessId, currentUser }) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Kunci baris akses harian
    const accessRes = await client.query(
      `
        SELECT
          id,
          user_id,
          token_id,
          TO_CHAR(access_date, 'YYYY-MM-DD') AS access_date,
          status,
          (access_date <= CURRENT_DATE) AS is_today_or_past,
          (access_date < CURRENT_DATE) AS is_past
        FROM gym_daily_accesses
        WHERE id = $1
        FOR UPDATE
      `,
      [accessId]
    );

    const access = accessRes.rows[0];
    if (!access) {
      throw new AppError('Data akses gym harian tidak ditemukan', 404);
    }

    if (currentUser.role !== 'ADMIN' && access.user_id !== currentUser.id) {
      throw new AppError('Anda tidak memiliki izin untuk membatalkan akses gym ini', 403);
    }

    if (access.status !== 'ACTIVE') {
      throw new AppError('Akses gym harian ini sudah dibatalkan sebelumnya', 400);
    }

    // 2. Aturan batas waktu batal: user maksimal H-1, admin tidak boleh membatalkan tanggal lewat
    if (currentUser.role !== 'ADMIN' && access.is_today_or_past) {
      throw new AppError(
        'Pembatalan akses gym harian hanya dapat dilakukan maksimal H-1 sebelum tanggal kunjungan',
        400
      );
    }

    if (currentUser.role === 'ADMIN' && access.is_past) {
      throw new AppError('Tidak dapat membatalkan akses gym untuk tanggal yang sudah lewat', 400);
    }

    // 3. Guard BR-06: cegah batal jika ada booking PT aktif di tanggal tsb & tidak punya membership bulanan
    const ptBookingRes = await client.query(
      `
        SELECT id
        FROM pt_bookings
        WHERE user_id = $1
          AND session_date = $2::date
          AND status = 'BOOKED'
        LIMIT 1
      `,
      [access.user_id, access.access_date]
    );

    if (ptBookingRes.rows.length > 0) {
      const monthlyRes = await client.query(
        `
          SELECT id
          FROM memberships
          WHERE user_id = $1
            AND status IN ('AKTIF', 'AKAN_HABIS')
            AND start_date <= $2::date
            AND end_date >= $2::date
          LIMIT 1
        `,
        [access.user_id, access.access_date]
      );

      if (monthlyRes.rows.length === 0) {
        throw new AppError(
          'Tidak dapat membatalkan akses gym harian karena Anda masih memiliki booking Private PT aktif pada tanggal tersebut. Batalkan booking PT terlebih dahulu',
          409
        );
      }
    }

    // 4. Ubah status gym_daily_accesses menjadi CANCELLED
    const cancelledRes = await client.query(
      `
        UPDATE gym_daily_accesses
        SET status = 'CANCELLED'
        WHERE id = $1
        RETURNING
          id,
          user_id,
          token_id,
          TO_CHAR(access_date, 'YYYY-MM-DD') AS access_date,
          status,
          created_at
      `,
      [accessId]
    );

    // 5. Kunci dompet token & kembalikan +1 token GYM_DAILY
    const tokenRes = await client.query(
      `
        SELECT id, user_id, token_type, balance
        FROM tokens
        WHERE id = $1
        FOR UPDATE
      `,
      [access.token_id]
    );

    const newBalance = tokenRes.rows[0].balance + 1;
    const updatedTokenRes = await client.query(
      `
        UPDATE tokens
        SET balance = $1, updated_at = NOW()
        WHERE id = $2
        RETURNING id, user_id, token_type, balance, updated_at
      `,
      [newBalance, access.token_id]
    );

    // 6. Catat mutasi refund pada token_transactions
    const txRes = await client.query(
      `
        INSERT INTO token_transactions (
          token_id, user_id, order_id, change_amount, balance_after, reason, reference_type, reference_id
        )
        VALUES ($1, $2, NULL, 1, $3, 'REFUND_CANCEL', 'GYM_DAILY_ACCESS', $4)
        RETURNING
          id, token_id, user_id, change_amount, balance_after,
          reason, reference_type, reference_id, created_at
      `,
      [access.token_id, access.user_id, newBalance, access.id]
    );

    await client.query('COMMIT');

    return {
      access: cancelledRes.rows[0],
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