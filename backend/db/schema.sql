CREATE SEQUENCE IF NOT EXISTS emp_code_seq START 1000;

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  emp_code      VARCHAR(20) UNIQUE NOT NULL,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(150) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role          VARCHAR(10) NOT NULL DEFAULT 'EMPLOYEE' CHECK (role IN ('EMPLOYEE','HR')),
  department    VARCHAR(80),
  designation   VARCHAR(80),
  joined_on     DATE NOT NULL DEFAULT CURRENT_DATE,
  leave_balance NUMERIC(5,1) NOT NULL DEFAULT 24.0,
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS attendance (
  id             SERIAL PRIMARY KEY,
  user_id        INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  work_date      DATE NOT NULL,
  check_in       TIMESTAMPTZ,
  check_out      TIMESTAMPTZ,
  worked_minutes INT NOT NULL DEFAULT 0,
  status         VARCHAR(12) NOT NULL DEFAULT 'IN_PROGRESS'
                 CHECK (status IN ('IN_PROGRESS','PRESENT','HALF_DAY','ABSENT','ON_LEAVE')),
  is_late        BOOLEAN NOT NULL DEFAULT FALSE,
  note           TEXT,
  edited_by      INT REFERENCES users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, work_date),
  CHECK (check_out IS NULL OR check_out >= check_in)
);
CREATE INDEX IF NOT EXISTS idx_att_date ON attendance(work_date);
CREATE INDEX IF NOT EXISTS idx_att_user_date ON attendance(user_id, work_date);

CREATE TABLE IF NOT EXISTS leave_ledger (
  id            SERIAL PRIMARY KEY,
  user_id       INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ledger_date   DATE NOT NULL,
  days          NUMERIC(3,1) NOT NULL,
  reason        VARCHAR(20) NOT NULL CHECK (reason IN ('ABSENT','HALF_DAY','LATE_MARKS','MANUAL')),
  attendance_id INT REFERENCES attendance(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ledger_user ON leave_ledger(user_id, ledger_date);

CREATE TABLE IF NOT EXISTS holidays (
  id           SERIAL PRIMARY KEY,
  holiday_date DATE UNIQUE NOT NULL,
  name         VARCHAR(100) NOT NULL
);
