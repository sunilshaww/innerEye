# Employee Attendance Management System

Full-stack attendance tracker with employee and HR dashboards, automatic working-hours calculation and rule-based leave deduction.

**Stack:** React 19 (Vite, Tailwind CSS 3, Recharts) · Node.js + Express · PostgreSQL · JWT · bcrypt · zod

## Features

| Requirement | Implementation |
|---|---|
| Employee login & registration | `/register` (password policy enforced), `/login`, JWT session, role-based routing |
| Check-in / check-out | One-click buttons with live IST clock; timestamps are always taken **server-side** |
| Working hours calculation | `check_out − check_in`, stored as minutes |
| Leave deduction calculation | Rule engine (see below), every deduction written to an auditable `leave_ledger` |
| Employee dashboard | Today card, monthly stats, calendar heatmap (with holidays), filtered history table, deduction history, month picker |
| Status tracking page | `/attendance` daily log showing each day's status (`PRESENT` / `HALF_DAY` / `ABSENT` / `ON_LEAVE` / `WEEKEND` / `HOLIDAY`) and deduction reasons |
| HR dashboard | Stat cards, 7-day / 30-day trend chart, searchable & filterable employee list, per-employee page, CSV report |
| Attendance status tracking | `PRESENT / HALF_DAY / ABSENT / ON_LEAVE / IN_PROGRESS` + late flag |
| HR corrections | Edit any record with a mandatory audit note; leave balance is reconciled automatically |
| Light / Dark theme | Built-in Light & Dark theme toggle across auth, employee, and HR views (`localStorage` persisted) |

## Business rules (configurable in `backend/src/config/rules.js`)

- Working days: Mon–Fri. Weekends and rows in the `holidays` table are non-working days.
- Shift starts **09:30 IST**, grace period **15 min** → check-in after **09:45** is a *late mark*.
- Worked time (check-out − check-in):

| Worked | Status | Leave deducted |
|---|---|---|
| ≥ 8 h | PRESENT | 0 |
| ≥ 4 h and < 8 h | HALF_DAY | 0.5 |
| < 4 h | ABSENT | 1 |

- Every **3rd late mark in a calendar month** deducts **0.5** leave.
- Nightly job (23:59 IST): employees with no record → ABSENT (−1). Checked in but never checked out → HALF_DAY (−0.5, note "Auto-closed: missed check-out"); HR can correct it.
- Each employee starts with **24** leave days. The balance may go negative (Loss of Pay).

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[React SPA<br/>Employee + HR dashboards]
  end
  subgraph API[Express API]
    MW[helmet · CORS · rate limit<br/>JWT auth · role guard · zod]
    C[Controllers<br/>auth · attendance · dashboard · hr]
    CALC[attendanceCalc + rules<br/>hours / status / late logic]
    JOB[node-cron<br/>nightly absentee job]
  end
  DB[(PostgreSQL)]
  UI -- REST/JSON + Bearer JWT --> MW --> C --> CALC
  C -- parameterised SQL, transactions --> DB
  JOB --> DB
```

## Database design (ER diagram)

```mermaid
erDiagram
  users ||--o{ attendance : records
  users ||--o{ leave_ledger : "is charged"
  attendance ||--o{ leave_ledger : "causes"
  users {
    int id PK
    varchar emp_code UK
    varchar email UK
    text password_hash
    varchar role "EMPLOYEE | HR"
    numeric leave_balance
    boolean is_active
  }
  attendance {
    int id PK
    int user_id FK
    date work_date "UNIQUE with user_id"
    timestamptz check_in
    timestamptz check_out
    int worked_minutes
    varchar status
    boolean is_late
    text note "audit note"
    int edited_by FK
  }
  leave_ledger {
    int id PK
    int user_id FK
    date ledger_date
    numeric days
    varchar reason "ABSENT | HALF_DAY | LATE_MARKS | MANUAL"
    int attendance_id FK
  }
  holidays {
    int id PK
    date holiday_date UK
    varchar name
  }
```

Design notes: `UNIQUE(user_id, work_date)` guarantees one record per day even under double-clicks or concurrent requests; a `CHECK` prevents check-out before check-in; `leave_balance` is a cached total and `leave_ledger` is the source of truth for audits; all multi-step updates run inside transactions with row locks (`FOR UPDATE`).

## Setup

**Prerequisites:** Node.js 18+, PostgreSQL 13+

```bash
# 1. Database
createdb attendance_db            # or: psql -U postgres -c "CREATE DATABASE attendance_db;"

# 2. Backend
cd backend
npm install
cp .env.example .env              # edit DATABASE_URL and set a long random JWT_SECRET
npm run db:init -- --seed         # schema + holidays + demo data (omit --seed for an empty DB)
npm run dev                       # http://localhost:5000

# 3. Frontend (new terminal)
cd frontend
npm install
cp .env.example .env
npm run dev                       # http://localhost:5173
```

The raw SQL is in `backend/db/` (`schema.sql`, `holidays.sql`, `seed.sql`) if you prefer to run it with `psql -f`.
For an empty database without demo data, create the HR account with `npm run seed:hr`.

### Demo logins (seed data)

| Role | Email | Password |
|---|---|---|
| HR | `hr@company.com` | `Hr@12345` |
| Employee | `employee1@company.com` | `Emp@12345` |
| Other employees | `priya@company.com`, `rohan@company.com`, `sneha@company.com`, `vikram@company.com`, `ananya@company.com`, `karan@company.com`, `ishita@company.com` | `Emp@12345` |

The seed contains two months of realistic attendance (late arrivals, half days, absences, leave) for 8 employees, with consistent ledgers and balances.

### Tests

```bash
cd backend && npm test    # 15 unit tests for the hours / status / late / IST-date logic
```

## API

All routes are prefixed with `/api`. Protected routes need `Authorization: Bearer <token>`. Importable collection: `docs/attendance.postman_collection.json` (also `docs/api.http`).

| Method | Route | Access | Purpose |
|---|---|---|---|
| POST | `/auth/register` | public | Create employee account |
| POST | `/auth/login` | public | Login, returns JWT |
| GET | `/auth/me` | any | Current user |
| POST | `/attendance/check-in` | employee | Check in (applies late rule) |
| POST | `/attendance/check-out` | employee | Check out, compute hours/status/deduction |
| GET | `/attendance/today` | any | Today's record |
| GET | `/attendance/my?month=YYYY-MM` | any | Own daily records |
| GET | `/dashboard/employee?month=YYYY-MM` | any | Stats, balance, deductions |
| GET | `/hr/summary?days=7\|30` | HR | Today's counts + 7-day / 30-day trend |
| GET | `/hr/employees?q=&department=` | HR | Employee list with today's status |
| GET | `/hr/employees/:id/attendance?from=&to=` | HR | One employee's records + deductions |
| PATCH | `/hr/attendance/:id` | HR | Correct a record (note required) |
| GET | `/hr/report?from=&to=&format=csv\|json` | HR | Period report / CSV export |

## Security

- Passwords hashed with bcrypt (cost 12); policy: 8+ chars, one uppercase, one number
- JWT with 8-hour expiry; role checks enforced **on the server** for every HR route
- Parameterised SQL everywhere (no string-built queries); zod validation on bodies and query params
- helmet headers, CORS restricted to the frontend origin, rate limiting on `/auth`
- Same error message for unknown email and wrong password (no user enumeration)
- Attendance times are set by the server, never trusted from the client
- CSV export neutralises spreadsheet formula injection (`=`, `+`, `-`, `@` prefixes)
- Secrets live in `.env` (git-ignored); `.env.example` is committed

## Assumptions & known trade-offs

- Shift timings, thresholds and leave quota are company-policy assumptions (the brief did not specify them) and are centralised in `rules.js`.
- A single shift per day; one check-in/check-out pair per employee per day.
- The JWT is kept in `localStorage` for simplicity; a hardened deployment would use an `httpOnly` cookie plus CSRF protection.
- HR corrections reverse and re-apply the *working-hours* deduction; late-mark deductions are not recalculated.
- No leave-application/approval workflow (the `ON_LEAVE` status exists in the schema for it). Natural next step.
- A check-out under 4 hours counts as ABSENT by rule, so testing check-in followed immediately by check-out will show an absence.
- Timezone is fixed to IST (`Asia/Kolkata`); all instants are stored as `timestamptz`.

## Project structure

```
backend/
  db/            schema.sql · holidays.sql · seed.sql
  src/
    config/      rules.js
    controllers/ auth · attendance · dashboard · hr
    middleware/  auth.js (JWT + role guard)
    jobs/        nightlyAbsent.js
    utils/       attendanceCalc.js (+ unit tests)
    scripts/     initDb.js · seedHr.js · generateSeed.js
frontend/src/
  ThemeContext.jsx · Layout.jsx · AuthContext.jsx · ProtectedRoute.jsx
  pages/         Login · Register · EmployeeDashboard · AttendanceTracking · HRDashboard · EmployeeDetail
  components/    CalendarHeatmap
docs/            Postman collection · api.http
```
