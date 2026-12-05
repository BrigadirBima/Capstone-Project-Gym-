-- =====================================================================
-- Aisyah Gym Management & Smart Reminder System (Tim A26-CS067)
-- schema.sql — PostgreSQL (Supabase / Neon / lokal). 7 tabel, idempotent.
-- Dihasilkan oleh notebooks/02_wrangling_cleaning.ipynb
-- =====================================================================

DROP TABLE IF EXISTS reminder_logs CASCADE;
DROP TABLE IF EXISTS ai_inference_logs CASCADE;
DROP TABLE IF EXISTS products CASCADE;
DROP TABLE IF EXISTS memberships CASCADE;
DROP TABLE IF EXISTS members CASCADE;
DROP TABLE IF EXISTS packages CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- 1) users ------------------------------------------------------------
CREATE TABLE users (
  user_id       SERIAL PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(150) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          VARCHAR(30) NOT NULL CHECK (role IN ('owner', 'admin')),
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2) packages ---------------------------------------------------------
CREATE TABLE packages (
  package_id    SERIAL PRIMARY KEY,
  package_code  VARCHAR(10) UNIQUE NOT NULL,
  package_type  VARCHAR(50) UNIQUE NOT NULL CHECK (package_type IN ('bulanan_reguler', 'bulanan_pt')),
  duration_days INT NOT NULL CHECK (duration_days = 30),
  price         INT NOT NULL CHECK (price > 0),
  is_active     BOOLEAN NOT NULL DEFAULT TRUE
);

-- 3) members ----------------------------------------------------------
CREATE TABLE members (
  member_id     VARCHAR(20) PRIMARY KEY,           -- format MBR-0001
  name          VARCHAR(120) NOT NULL,             -- dari name_alias (sintetis)
  phone         VARCHAR(20) UNIQUE NOT NULL,       -- dari phone_dummy (62800000xxxx)
  join_date     DATE NOT NULL,
  member_status VARCHAR(20) NOT NULL CHECK (member_status IN ('active', 'expired')),
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 4) memberships ------------------------------------------------------
CREATE TABLE memberships (
  membership_id     SERIAL PRIMARY KEY,
  member_id         VARCHAR(20) NOT NULL REFERENCES members(member_id) ON DELETE CASCADE,
  package_id        INT NOT NULL REFERENCES packages(package_id),
  package_type      VARCHAR(50) NOT NULL CHECK (package_type IN ('bulanan_reguler', 'bulanan_pt')),
  total_due         INT NOT NULL CHECK (total_due > 0),
  start_date        DATE NOT NULL,
  end_date          DATE NOT NULL CHECK (end_date > start_date),
  payment_status    VARCHAR(20) NOT NULL CHECK (payment_status IN ('lunas', 'belum_lunas')),
  payment_method    VARCHAR(20) NOT NULL CHECK (payment_method IN ('transfer', 'cash', 'none')),
  paid_at           DATE NULL,
  membership_status VARCHAR(20) NOT NULL CHECK (membership_status IN ('active', 'expiring_soon', 'expired')),
  created_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_payment_consistency CHECK (
    (payment_status = 'lunas' AND payment_method IN ('transfer', 'cash') AND paid_at IS NOT NULL)
    OR (payment_status = 'belum_lunas' AND payment_method = 'none' AND paid_at IS NULL)
  )
);

-- 5) products (konten utama dikerjakan paralel oleh rekan tim) -------------
CREATE TABLE products (
  product_id  VARCHAR(20) PRIMARY KEY,             -- format PRD-001
  name        VARCHAR(150) NOT NULL,
  category    VARCHAR(50) NOT NULL,
  price       INT NOT NULL CHECK (price > 0),
  image_url   TEXT,
  description TEXT,
  composition TEXT,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE
);

-- 6) ai_inference_logs (diisi FastAPI saat runtime) ------------------------
CREATE TABLE ai_inference_logs (
  inference_id   SERIAL PRIMARY KEY,
  member_id      VARCHAR(20) NOT NULL REFERENCES members(member_id) ON DELETE CASCADE,
  membership_id  INT NOT NULL REFERENCES memberships(membership_id) ON DELETE CASCADE,
  model_version  VARCHAR(50) NOT NULL,
  risk_level     VARCHAR(10) NOT NULL CHECK (risk_level IN ('LOW', 'MEDIUM', 'HIGH')),
  probability    NUMERIC(5,4) NOT NULL CHECK (probability >= 0 AND probability <= 1),
  prompt_version VARCHAR(50),
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 7) reminder_logs ----------------------------------------------------
CREATE TABLE reminder_logs (
  reminder_id     SERIAL PRIMARY KEY,
  member_id       VARCHAR(20) NOT NULL REFERENCES members(member_id) ON DELETE CASCADE,
  membership_id   INT NOT NULL REFERENCES memberships(membership_id) ON DELETE CASCADE,
  offset_code     VARCHAR(10) NOT NULL CHECK (offset_code IN ('H-7', 'H-5', 'H-2', 'H-0')),
  scheduled_at    TIMESTAMP NOT NULL,
  sent_at         TIMESTAMP NULL,
  risk_level      VARCHAR(10) NOT NULL CHECK (risk_level IN ('LOW', 'MEDIUM', 'HIGH')),
  message         TEXT NOT NULL,
  status          VARCHAR(20) NOT NULL CHECK (status IN ('sent', 'failed', 'pending')),
  attempts        INT NOT NULL DEFAULT 1 CHECK (attempts BETWEEN 1 AND 3),
  error_message   TEXT NULL,
  idempotency_key VARCHAR(100) UNIQUE NOT NULL
);

-- Indexes -------------------------------------------------------------
CREATE INDEX idx_memberships_member_id         ON memberships(member_id);
CREATE INDEX idx_memberships_end_date          ON memberships(end_date);
CREATE INDEX idx_memberships_membership_status ON memberships(membership_status);
CREATE INDEX idx_reminder_logs_membership_id   ON reminder_logs(membership_id);
CREATE INDEX idx_reminder_logs_member_id       ON reminder_logs(member_id);
CREATE INDEX idx_reminder_logs_scheduled_at    ON reminder_logs(scheduled_at);
CREATE INDEX idx_ai_inference_logs_member_id   ON ai_inference_logs(member_id);
