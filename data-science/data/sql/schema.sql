-- =====================================================================
-- Aisyah GYM Muslimah — Management, Token & Smart Reminder System
-- File    : schema.sql (PostgreSQL — Supabase / Neon / PostgreSQL lokal)
-- Acuan   : Analisis & Desain Sistem Aisyah GYM (Tim FS — 14 Tabel, Fix)
-- Dihasilkan oleh: notebooks/02_wrangling_cleaning.ipynb
-- =====================================================================

-- 0) Bersihkan tabel & tipe ENUM lama agar idempotent
DROP TABLE IF EXISTS reminder_logs CASCADE;
DROP TABLE IF EXISTS risk_predictions CASCADE;
DROP TABLE IF EXISTS pt_bookings CASCADE;
DROP TABLE IF EXISTS trainer_schedules CASCADE;
DROP TABLE IF EXISTS trainers CASCADE;
DROP TABLE IF EXISTS gym_daily_accesses CASCADE;
DROP TABLE IF EXISTS token_transactions CASCADE;
DROP TABLE IF EXISTS tokens CASCADE;
DROP TABLE IF EXISTS memberships CASCADE;
DROP TABLE IF EXISTS payment_webhook_logs CASCADE;
DROP TABLE IF EXISTS payments CASCADE;
DROP TABLE IF EXISTS orders CASCADE;
DROP TABLE IF EXISTS membership_plans CASCADE;
DROP TABLE IF EXISTS users CASCADE;

DROP TYPE IF EXISTS reminder_status_enum CASCADE;
DROP TYPE IF EXISTS reminder_type_enum CASCADE;
DROP TYPE IF EXISTS risk_level_enum CASCADE;
DROP TYPE IF EXISTS pt_booking_status_enum CASCADE;
DROP TYPE IF EXISTS gym_daily_status_enum CASCADE;
DROP TYPE IF EXISTS token_tx_reason_enum CASCADE;
DROP TYPE IF EXISTS token_type_enum CASCADE;
DROP TYPE IF EXISTS membership_status_enum CASCADE;
DROP TYPE IF EXISTS payment_status_enum CASCADE;
DROP TYPE IF EXISTS order_status_enum CASCADE;
DROP TYPE IF EXISTS plan_category_enum CASCADE;
DROP TYPE IF EXISTS user_role_enum CASCADE;

-- 1) 12 Tipe ENUM Baku FS
CREATE TYPE user_role_enum AS ENUM ('ADMIN', 'USER');
CREATE TYPE plan_category_enum AS ENUM ('GYM_REGULER', 'PT_TOPUP', 'BUNDLING');
CREATE TYPE order_status_enum AS ENUM ('PENDING', 'PAID', 'CANCELLED', 'EXPIRED');
CREATE TYPE payment_status_enum AS ENUM ('PENDING', 'PAID', 'FAILED', 'EXPIRED', 'REFUNDED');
CREATE TYPE membership_status_enum AS ENUM ('AKTIF', 'AKAN_HABIS', 'KEDALUWARSA', 'DIBATALKAN');
CREATE TYPE token_type_enum AS ENUM ('GYM_DAILY', 'PT_SESSION');
CREATE TYPE token_tx_reason_enum AS ENUM (
  'PURCHASE', 'REDEEM_GYM_DAILY', 'BOOKING_PT', 'REFUND_CANCEL', 'ADMIN_ADJUSTMENT'
);
CREATE TYPE gym_daily_status_enum AS ENUM ('ACTIVE', 'CANCELLED');
CREATE TYPE pt_booking_status_enum AS ENUM ('BOOKED', 'CANCELLED', 'COMPLETED', 'NO_SHOW');
CREATE TYPE risk_level_enum AS ENUM ('TINGGI', 'SEDANG', 'RENDAH');
CREATE TYPE reminder_type_enum AS ENUM ('H7', 'H5', 'H2', 'H0', 'PT_SESSION', 'PAYMENT');
CREATE TYPE reminder_status_enum AS ENUM ('SCHEDULED', 'SENT', 'FAILED', 'CANCELLED');

-- 2) Tabel 1: users (BR-01: tanpa email & tanpa member_profiles)
CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(120) NOT NULL,
  phone         VARCHAR(20) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          user_role_enum NOT NULL DEFAULT 'USER',
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3) Tabel 2: membership_plans (3 kategori: GYM_REGULER, PT_TOPUP, BUNDLING)
CREATE TABLE membership_plans (
  id                     SERIAL PRIMARY KEY,
  name                   VARCHAR(120) UNIQUE NOT NULL,
  category               plan_category_enum NOT NULL,
  duration_days          INT NOT NULL DEFAULT 0 CHECK (duration_days IN (0, 30)),
  gym_daily_token_amount INT NOT NULL DEFAULT 0 CHECK (gym_daily_token_amount >= 0),
  pt_token_amount        INT NOT NULL DEFAULT 0 CHECK (pt_token_amount >= 0),
  price                  NUMERIC(12, 2) NOT NULL CHECK (price > 0),
  is_active              BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT chk_plan_category_rules CHECK (
    (category = 'GYM_REGULER' AND pt_token_amount = 0 AND (
      (duration_days = 0 AND gym_daily_token_amount > 0) OR
      (duration_days = 30 AND gym_daily_token_amount = 0)
    ))
    OR (category = 'PT_TOPUP' AND duration_days = 0 AND gym_daily_token_amount = 0 AND pt_token_amount > 0)
    OR (category = 'BUNDLING' AND duration_days = 30 AND gym_daily_token_amount = 0 AND pt_token_amount > 0)
  )
);

-- 4) Tabel 3: orders
CREATE TABLE orders (
  id           SERIAL PRIMARY KEY,
  user_id      INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id      INT NOT NULL REFERENCES membership_plans(id),
  total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount > 0),
  status       order_status_enum NOT NULL DEFAULT 'PENDING',
  expired_at   TIMESTAMP NOT NULL,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_orders_expiry CHECK (expired_at >= created_at)
);

-- 5) Tabel 4: payments (BR-02: 1-to-1 dengan orders, lunas penuh via Payment Gateway)
CREATE TABLE payments (
  id          SERIAL PRIMARY KEY,
  order_id    INT UNIQUE NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  gateway_ref VARCHAR(100) UNIQUE NOT NULL,
  method      VARCHAR(50) NOT NULL,
  amount      NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  status      payment_status_enum NOT NULL DEFAULT 'PENDING',
  paid_at     TIMESTAMP NULL,
  CONSTRAINT chk_payments_paid_at CHECK (
    (status IN ('PAID', 'REFUNDED') AND paid_at IS NOT NULL)
    OR (status IN ('PENDING', 'FAILED', 'EXPIRED') AND paid_at IS NULL)
  )
);

-- 6) Tabel 5: payment_webhook_logs
CREATE TABLE payment_webhook_logs (
  id              SERIAL PRIMARY KEY,
  payment_id      INT NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  payload         JSONB NOT NULL,
  signature_valid BOOLEAN NOT NULL,
  received_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 7) Tabel 6: memberships (BR-04: 30 hari dari tanggal bayar)
CREATE TABLE memberships (
  id         SERIAL PRIMARY KEY,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id    INT NOT NULL REFERENCES membership_plans(id),
  order_id   INT UNIQUE NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  start_date DATE NOT NULL,
  end_date   DATE NOT NULL,
  status     membership_status_enum NOT NULL DEFAULT 'AKTIF',
  CONSTRAINT chk_memberships_dates CHECK (end_date > start_date)
);

-- 8) Tabel 7: tokens (dompet currency GYM_DAILY & PT_SESSION per user)
CREATE TABLE tokens (
  id         SERIAL PRIMARY KEY,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_type token_type_enum NOT NULL,
  balance    INT NOT NULL DEFAULT 0 CHECK (balance >= 0),
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_tokens_user_type UNIQUE (user_id, token_type)
);

-- 9) Tabel 8: token_transactions
CREATE TABLE token_transactions (
  id             SERIAL PRIMARY KEY,
  token_id       INT NOT NULL REFERENCES tokens(id) ON DELETE CASCADE,
  user_id        INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  order_id       INT NULL REFERENCES orders(id) ON DELETE SET NULL,
  change_amount  INT NOT NULL CHECK (change_amount <> 0),
  balance_after  INT NOT NULL CHECK (balance_after >= 0),
  reason         token_tx_reason_enum NOT NULL,
  reference_type VARCHAR(50) NULL,
  reference_id   INT NULL,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 10) Tabel 9: gym_daily_accesses (BR-03)
CREATE TABLE gym_daily_accesses (
  id          SERIAL PRIMARY KEY,
  user_id     INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_id    INT NOT NULL REFERENCES tokens(id),
  access_date DATE NOT NULL,
  status      gym_daily_status_enum NOT NULL DEFAULT 'ACTIVE',
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX uq_gym_daily_user_date_active
  ON gym_daily_accesses (user_id, access_date)
  WHERE status = 'ACTIVE';

-- 11) Tabel 10: trainers
CREATE TABLE trainers (
  id        SERIAL PRIMARY KEY,
  name      VARCHAR(120) NOT NULL,
  phone     VARCHAR(20) UNIQUE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- 12) Tabel 11: trainer_schedules (BR-07: ISO day_of_week 1=Senin..7=Minggu)
CREATE TABLE trainer_schedules (
  id          SERIAL PRIMARY KEY,
  trainer_id  INT NOT NULL REFERENCES trainers(id) ON DELETE CASCADE,
  day_of_week INT NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
  start_time  TIME NOT NULL,
  end_time    TIME NOT NULL,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT chk_trainer_schedule_time CHECK (end_time > start_time)
);

-- 13) Tabel 12: pt_bookings (BR-06, BR-08)
CREATE TABLE pt_bookings (
  id           SERIAL PRIMARY KEY,
  user_id      INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_id     INT NOT NULL REFERENCES tokens(id),
  trainer_id   INT NOT NULL REFERENCES trainers(id),
  session_date DATE NOT NULL,
  start_time   TIME NOT NULL,
  end_time     TIME NOT NULL,
  tokens_used  INT NOT NULL DEFAULT 1 CHECK (tokens_used > 0),
  status       pt_booking_status_enum NOT NULL DEFAULT 'BOOKED',
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_pt_booking_time CHECK (end_time > start_time)
);

CREATE UNIQUE INDEX uq_pt_bookings_trainer_slot_booked
  ON pt_bookings (trainer_id, session_date, start_time)
  WHERE status = 'BOOKED';

CREATE UNIQUE INDEX uq_pt_bookings_user_slot_booked
  ON pt_bookings (user_id, session_date, start_time)
  WHERE status = 'BOOKED';

-- 14) Tabel 13: risk_predictions
CREATE TABLE risk_predictions (
  id            SERIAL PRIMARY KEY,
  membership_id INT NOT NULL REFERENCES memberships(id) ON DELETE CASCADE,
  risk_level    risk_level_enum NOT NULL,
  score         DOUBLE PRECISION NOT NULL CHECK (score >= 0.0 AND score <= 1.0),
  predicted_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 15) Tabel 14: reminder_logs (BR-10)
CREATE TABLE reminder_logs (
  id            SERIAL PRIMARY KEY,
  membership_id INT NOT NULL REFERENCES memberships(id) ON DELETE CASCADE,
  type          reminder_type_enum NOT NULL,
  message       TEXT NOT NULL,
  status        reminder_status_enum NOT NULL DEFAULT 'SCHEDULED',
  scheduled_at  TIMESTAMP NOT NULL,
  sent_at       TIMESTAMP NULL,
  CONSTRAINT chk_reminder_sent_at CHECK (
    (status = 'SENT' AND sent_at IS NOT NULL)
    OR (status IN ('SCHEDULED', 'FAILED', 'CANCELLED') AND sent_at IS NULL)
  )
);

-- 16) Operational Indexes
CREATE INDEX idx_orders_user_status             ON orders(user_id, status);
CREATE INDEX idx_orders_created_at              ON orders(created_at);
CREATE INDEX idx_payments_status_paid_at        ON payments(status, paid_at);
CREATE INDEX idx_memberships_user_end_date      ON memberships(user_id, end_date);
CREATE INDEX idx_memberships_status_end_date    ON memberships(status, end_date);
CREATE INDEX idx_token_tx_user_created          ON token_transactions(user_id, created_at);
CREATE INDEX idx_gym_daily_user_date            ON gym_daily_accesses(user_id, access_date);
CREATE INDEX idx_trainer_sched_day_active       ON trainer_schedules(day_of_week, is_active);
CREATE INDEX idx_pt_bookings_user_date          ON pt_bookings(user_id, session_date);
CREATE INDEX idx_pt_bookings_trainer_date       ON pt_bookings(trainer_id, session_date);
CREATE INDEX idx_risk_predictions_membership    ON risk_predictions(membership_id, predicted_at DESC);
CREATE INDEX idx_reminder_logs_membership_type  ON reminder_logs(membership_id, type, status);
CREATE INDEX idx_reminder_logs_scheduled_at     ON reminder_logs(scheduled_at);
