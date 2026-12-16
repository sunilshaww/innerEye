# Employee Attendance Management System

Full-stack Employee Attendance Management System built for **Inner Eye Consultancy Services LLP**, featuring role-based Employee & HR dashboards, server-side IST check-in/check-out, automatic working-hours & leave-deduction calculation, an auditable leave ledger, and Light/Dark UI support.

**Tech Stack:** React 19 (Vite 6, React Router 7, Tailwind CSS 3, Recharts, Axios) · Node.js + Express 5 · PostgreSQL (`pg`, raw SQL) · JWT · bcrypt · Zod · Helmet · `node-cron` · Jest

---

## Table of Contents
1. [Features](#features)
2. [System Design & Architecture](#system-design--architecture)
3. [Database Design & Schema](#database-design--schema)
4. [Business Rules](#business-rules)
5. [Quick Start (Run Locally)](#quick-start-run-locally)
6. [Demo Logins](#demo-logins)
7. [API Reference](#api-reference)
8. [Security](#security)
9. [Tests & API Collections](#tests--api-collections)
10. [Assumptions & Known Trade-offs](#assumptions--known-trade-offs)
11. [Project Structure](#project-structure)

---

## Features

| Area | Implementation |
|---|---|
| **Employee Login & Registration** | `/register` (self-registration with password policy), `/login`, JWT auth, role-based route guards (`EMPLOYEE` / `HR`) |
| **Attendance Check-In / Check-Out** | One-click punch buttons with live IST clock; timestamps are generated **strictly server-side** |
| **Working Hours Calculation** | `check_out − check_in` stored as `worked_minutes`, automatically resolved to `PRESENT`, `HALF_DAY`, or `ABSENT` |
| **Leave Deduction Calculation** | Rule engine writes every deduction into an auditable `leave_ledger` table and updates `leave_balance` transactionally |
| **Employee Dashboard (`/dashboard`)** | Today's punch card, monthly stat cards, color-coded calendar heatmap (with holidays), status-filtered history table, leave deductions, **Loss of Pay** indicator (`balance < 0`) |
| **Status Tracking (`/attendance`)** | Day-by-day monthly tracker showing `PRESENT`, `HALF_DAY`, `ABSENT`, `ON_LEAVE`, `WEEKEND`, `HOLIDAY`, late flags, and deduction reasons |
| **HR Dashboard (`/hr`)** | 5 live summary cards, 7-day / 30-day Recharts bar chart, searchable & filterable employee directory (department + today status), CSV export |
| **HR Employee Detail (`/hr/employees/:id`)** | Per-employee monthly calendar, daily records, deduction ledger, and manual attendance correction modal with mandatory audit note |
| **Light / Dark Theme** | Theme toggle across all auth, employee, and HR screens (`localStorage` persisted) |

---

## System Design & Architecture

### 1. High-Level Architecture

```mermaid
flowchart LR
  subgraph Client["Browser (React 19 SPA)"]
    UI["Pages: Login / Register\nEmployeeDashboard / AttendanceTracking\nHRDashboard / EmployeeDetail"]
    CTX["Contexts: AuthContext + ThemeContext\nAxios JWT Interceptor"]
  end

  subgraph Server["Express 5 REST API (/api)"]
    MW["Middleware Stack\nhelmet · cors · rate-limit · JSON 10kb\nrequireAuth (JWT) · requireRole · Zod"]
    CTRL["Controllers\nauth · attendance · dashboard · hr"]
    RULES["Rule Engine\nconfig/rules.js + utils/attendanceCalc.js"]
    CRON["Nightly Cron (23:59 IST)\njobs/nightlyAbsent.js"]
  end

  DB[("PostgreSQL\nusers · attendance\nleave_ledger · holidays")]

  UI --> CTX -- "HTTPS / REST JSON + Bearer JWT" --> MW --> CTRL --> RULES
  CTRL -- "Parameterized SQL + Transactions (FOR UPDATE)" --> DB
  CRON -- "Auto-absent & missed check-out" --> DB
```

### 2. Attendance & Leave Deduction Flow

```mermaid
flowchart TD
  A["Employee clicks Check In"] --> B{"Weekend or Holiday?"}
  B -- Yes --> B1["400 Error: Non-working day"]
  B -- No --> C["Insert attendance row\nUNIQUE(user_id, work_date)"]
  C --> D{"IST time > 09:45?"}
  D -- Yes --> E["is_late = true\nCount monthly late marks"]
  E --> F{"Every 3rd late mark?"}
  F -- Yes --> G["Insert -0.5 LATE_MARKS in leave_ledger\nDeduct 0.5 from leave_balance"]
  D -- No --> H["Checked in on time"]

  I["Employee clicks Check Out"] --> J["worked_minutes = check_out - check_in"]
  J --> K{"Minutes worked?"}
  K -- ">= 480 (8h)" --> L["Status: PRESENT (0 deduction)"]
  K -- "240..479 (4h-8h)" --> M["Status: HALF_DAY (-0.5 leave_ledger)"]
  K -- "< 240 (<4h)" --> N["Status: ABSENT (-1.0 leave_ledger)"]

  O["23:59 IST Nightly Cron"] --> P["No check-in -> ABSENT (-1.0)\nChecked in, no check-out -> HALF_DAY (-0.5)"]
```

### 3. Tech Choices & Why

- **React + Vite + Tailwind CSS:** Fast SPA development, responsive utility styling, and clean Light/Dark theme support without heavy UI library lock-in.
- **Node.js + Express 5 + raw `pg` SQL (no heavy ORM):** Keeps SQL explicit, readable, and deterministic for transactions (`BEGIN` / `COMMIT` / `ROLLBACK`), `FOR UPDATE` row locks, `FILTER (WHERE ...)` aggregations, and `generate_series` trend queries.
- **Zod + Helmet + Rate Limiting:** Enforces strict input schemas at API boundaries, hardens HTTP headers, and protects `/api/auth` against brute-force attempts.

---

## Database Design & Schema

### ER Diagram

```mermaid
erDiagram
  users ||--o{ attendance : "records"
  users ||--o{ leave_ledger : "is charged"
  attendance ||--o{ leave_ledger : "triggers"

  users {
    int id PK
    varchar emp_code UK "Auto-generated via emp_code_seq"
    varchar name
    varchar email UK
    text password_hash "bcrypt cost 12"
    varchar role "EMPLOYEE | HR"
    varchar department
    varchar designation
    date joined_on
    numeric leave_balance "Default 24.0 (can go negative = Loss of Pay)"
    boolean is_active
    timestamptz created_at
  }

  attendance {
    int id PK
    int user_id FK
    date work_date "UNIQUE(user_id, work_date)"
    timestamptz check_in
    timestamptz check_out "CHECK (check_out IS NULL OR check_out >= check_in)"
    int worked_minutes
    varchar status "IN_PROGRESS | PRESENT | HALF_DAY | ABSENT | ON_LEAVE"
    boolean is_late
    text note "Audit note (HR / cron)"
    int edited_by FK "References users(id)"
    timestamptz created_at
  }

  leave_ledger {
    int id PK
    int user_id FK
    date ledger_date
    numeric days
    varchar reason "ABSENT | HALF_DAY | LATE_MARKS | MANUAL"
    int attendance_id FK
    timestamptz created_at
  }

  holidays {
    int id PK
    date holiday_date UK
    varchar name
  }
```

### Schema Highlights (`backend/db/schema.sql`)
- **`users`**: Stores employee/HR profiles, `emp_code` (from `emp_code_seq` starting at `1000`), `password_hash`, `role`, and cached `leave_balance` (`NUMERIC(5,1)`).
- **`attendance`**: One row per employee per day enforced at the DB level via `UNIQUE (user_id, work_date)`. A `CHECK` constraint prevents `check_out < check_in`. Indexed on `(work_date)` and `(user_id, work_date)`.
- **`leave_ledger`**: Immutable-style audit trail linking every leave deduction (`ABSENT`, `HALF_DAY`, `LATE_MARKS`, `MANUAL`) back to the user and attendance row.
- **`holidays`**: Company non-working dates checked during check-in and the nightly cron job.

---

## Business Rules

All thresholds are centralized in [`backend/src/config/rules.js`](backend/src/config/rules.js):

- **Working days:** Monday–Friday. Weekends and rows in `holidays` are non-working days.
- **Shift & grace:** Shift starts at **09:30 IST** with a **15-minute grace period** (check-in at `09:45` is on time; `09:46+` sets `is_late = true`).
- **Worked hours & status:**
  - **≥ 8 hours (`480` min):** `PRESENT` (`0` leave deducted)
  - **≥ 4 hours and < 8 hours (`240–479` min):** `HALF_DAY` (`0.5` leave deducted)
  - **< 4 hours (`< 240` min):** `ABSENT` (`1` leave deducted)
- **Late-mark penalty:** Every **3rd late mark** in a calendar month deducts **0.5** leave day.
- **Nightly job (`23:59 IST`):**
  - Active `EMPLOYEE` with no attendance row → auto-marked `ABSENT` (`-1` leave).
  - Active `EMPLOYEE` still `IN_PROGRESS` (checked in, never checked out) → auto-closed as `HALF_DAY` (`-0.5` leave, note `"Auto-closed: missed check-out"`).
- **Annual quota:** `24.0` leave days; balance may go negative (shown as **Loss of Pay**).

---

## Quick Start (Run Locally)

**Prerequisites:** Node.js 18+ (tested on Node 20 LTS) and PostgreSQL 13+ (or Docker).

### Step 1: Clone the repository

```bash
git clone https://github.com/sunilshaww/innerEye.git
cd innerEye
```

### Step 2: Start PostgreSQL & create `attendance_db`

Choose **either** local PostgreSQL or Docker:

- **Option A — Local PostgreSQL:**
  ```bash
  createdb attendance_db
  # or: psql -U postgres -c "CREATE DATABASE attendance_db;"
  ```
- **Option B — Docker (one command):**
  ```bash
  docker run --name attendance-pg -e POSTGRES_PASSWORD=password -e POSTGRES_DB=attendance_db -p 5432:5432 -d postgres:16
  ```

### Step 3: Configure & start the Backend

- **Mac / Linux (bash):**
  ```bash
  cd backend
  npm install
  cp .env.example .env
  ```
- **Windows (PowerShell):**
  ```powershell
  cd backend
  npm install
  Copy-Item .env.example .env
  ```

Edit `backend/.env` if your PostgreSQL username/password differs from `postgres:password`, and set a strong random `JWT_SECRET`. Then initialize the schema, holidays, and 2 months of demo data:

```bash
npm run db:init -- --seed     # runs schema.sql + holidays.sql + seed.sql
npm run dev                   # starts API at http://localhost:5000
```

> **Note:** Omit `--seed` (`npm run db:init`) for an empty database, and run `npm run seed:hr` to create only the HR admin account. Raw SQL files are also in `backend/db/` if you prefer `psql -f`.

### Step 4: Configure & start the Frontend (new terminal)

- **Mac / Linux (bash):**
  ```bash
  cd frontend
  npm install
  cp .env.example .env
  npm run dev                   # starts UI at http://localhost:5173
  ```
- **Windows (PowerShell):**
  ```powershell
  cd frontend
  npm install
  Copy-Item .env.example .env
  npm run dev                   # starts UI at http://localhost:5173
  ```

Open **http://localhost:5173** in your browser.

---

## Demo Logins

| Role | Email | Password |
|---|---|---|
| **HR Admin** | `hr@company.com` | `Hr@12345` |
| **Employee** | `employee1@company.com` | `Emp@12345` |
| **Other Employees** | `priya@company.com`, `rohan@company.com`, `sneha@company.com`, `vikram@company.com`, `ananya@company.com`, `karan@company.com`, `ishita@company.com` | `Emp@12345` |

The seed dataset includes **2 months** of realistic attendance (present, late marks, half days, absences, approved leave) for 8 employees with consistent `leave_ledger` rows and balances.

---

## API Reference

All endpoints are prefixed with `/api`. Protected routes require `Authorization: Bearer <token>`.

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `POST` | `/auth/register` | Public | Self-register an employee account |
| `POST` | `/auth/login` | Public | Authenticate and return JWT + user profile |
| `GET` | `/auth/me` | Any auth | Get current logged-in user |
| `POST` | `/attendance/check-in` | `EMPLOYEE` | Record server-side check-in & check 3rd late mark |
| `POST` | `/attendance/check-out` | `EMPLOYEE` | Record check-out, calculate hours, status & deduction |
| `GET` | `/attendance/today` | Any auth | Fetch today's attendance record |
| `GET` | `/attendance/my?month=YYYY-MM` | Any auth | Monthly daily attendance with linked deductions |
| `GET` | `/dashboard/employee?month=YYYY-MM` | Any auth | Monthly stats, leave balance, holidays, recent deductions |
| `GET` | `/hr/summary?days=7\|30` | `HR` | Today's summary counts + 7-day or 30-day trend |
| `GET` | `/hr/employees?q=&department=` | `HR` | Searchable/filterable employee list with today's status |
| `GET` | `/hr/employees/:id/attendance?from=&to=` | `HR` | Per-employee attendance & deduction history |
| `PATCH` | `/hr/attendance/:id` | `HR` | Correct attendance times with mandatory audit note |
| `GET` | `/hr/report?from=&to=&format=csv\|json` | `HR` | Period attendance summary in JSON or CSV export |

---

## Security

- **Password hashing:** `bcrypt` with cost factor `12`; policy requires `8+` characters, at least 1 uppercase letter, and 1 number.
- **Authentication & RBAC:** JWT (`8h` expiry); `requireRole('HR')` enforced server-side on every HR endpoint.
- **SQL & Input safety:** Parameterized SQL queries (`$1, $2, ...`) everywhere; `zod` schema validation on request bodies and query parameters.
- **HTTP & Abuse protection:** `helmet` headers, origin-restricted CORS (`FRONTEND_URL`), `10kb` JSON body limit, and rate limiting (`50 req / 15 min`) on `/api/auth`.
- **Anti-enumeration & Integrity:** Identical error message for invalid email or wrong password; attendance timestamps are always generated server-side; CSV export neutralizes formula injection (`=`, `+`, `-`, `@`).
- **Secrets management:** `.env` is git-ignored; only `.env.example` templates are committed.

---

## Tests & API Collections

```bash
cd backend
npm test        # Runs 15 Jest unit tests in src/utils/attendanceCalc.test.js
```

API test collections are included in [`docs/`](docs/):
- **Postman:** [`docs/attendance.postman_collection.json`](docs/attendance.postman_collection.json)
- **VS Code REST Client:** [`docs/api.http`](docs/api.http)

---

## Assumptions & Known Trade-offs

- Shift timings, thresholds, and annual leave quota are company-policy assumptions centralized in `backend/src/config/rules.js`.
- Single shift per day (one check-in / check-out pair per employee per day).
- JWT is stored in `localStorage` for SPA simplicity; a stricter production deployment would use an `httpOnly` cookie with CSRF protection.
- HR corrections reverse and re-apply working-hours deductions (`ABSENT` / `HALF_DAY`); previously triggered late-mark deductions are not recalculated automatically.
- `ON_LEAVE` status is supported in the schema and UI; a full employee leave-request/approval workflow is a natural next step.
- Checking out under 4 hours marks `ABSENT` per rule, so an immediate check-in followed by check-out during manual testing will record an absence.
- All business dates use IST (`Asia/Kolkata`), and instants are stored as PostgreSQL `timestamptz`.

---

## Project Structure

```text
innerEye/
├── .gitignore
├── README.md
├── docs/
│   ├── api.http
│   └── attendance.postman_collection.json
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── db/
│   │   ├── schema.sql
│   │   ├── holidays.sql
│   │   └── seed.sql
│   └── src/
│       ├── app.js
│       ├── config/rules.js
│       ├── db/pool.js
│       ├── middleware/auth.js
│       ├── controllers/
│       │   ├── authController.js
│       │   ├── attendanceController.js
│       │   ├── dashboardController.js
│       │   └── hrController.js
│       ├── jobs/nightlyAbsent.js
│       ├── utils/
│       │   ├── attendanceCalc.js
│       │   └── attendanceCalc.test.js
│       └── scripts/
│           ├── initDb.js
│           ├── seedHr.js
│           └── generateSeed.js
└── frontend/
    ├── .env.example
    ├── index.html
    ├── package.json
    ├── tailwind.config.js
    └── src/
        ├── App.jsx
        ├── main.jsx
        ├── api.js
        ├── utils.jsx
        ├── AuthContext.jsx
        ├── ThemeContext.jsx
        ├── ProtectedRoute.jsx
        ├── Layout.jsx
        ├── components/CalendarHeatmap.jsx
        └── pages/
            ├── Login.jsx
            ├── Register.jsx
            ├── EmployeeDashboard.jsx
            ├── AttendanceTracking.jsx
            ├── HRDashboard.jsx
            └── EmployeeDetail.jsx
```
