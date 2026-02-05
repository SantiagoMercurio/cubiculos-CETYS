# Library Study Room Reservation System

Web app for booking library study rooms: a student flow (book with email verification) and an admin panel (reservations, rooms, announcements, student whitelist).

Built as a portfolio / demo project for CETYS library workflows. It is not a claimed production deployment.

## Requirements

- Node.js 18+
- npm
- A [Supabase](https://supabase.com) project (student whitelist)
- A Gmail account with 2-step verification (to send verification codes)

## Setup

### 1. Clone and install

```bash
git clone https://github.com/mercuriorenau/Library-Reservation-System-CETYS.git
cd Library-Reservation-System-CETYS
npm install
```

### 2. Environment variables

```bash
cp env.example .env.local
```

Configure `.env.local`:

| Variable | Description |
|----------|-------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL (Dashboard → Settings → API) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon/public key from the same project |
| `SUPABASE_SERVICE_ROLE_KEY` | Service-role key (server only; never expose to the client) |
| `ADMIN_USER` | Admin panel username |
| `ADMIN_PASS` | Admin panel password |
| `SESSION_SECRET` | Secret for signing admin sessions (min 32 chars). Generate with: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `DATABASE_URL` | Postgres URL (optional; only for `npm run seed`) |
| `GMAIL_USER` | Gmail address that sends verification codes |
| `GMAIL_APP_PASSWORD` | Gmail app password (16 characters) |
| `GMAIL_FROM_NAME` | From display name (e.g. "CETYS Library") |

Do not commit `.env` or `.env.local` (they are gitignored). Use `env.example` as the template.

### 3. Supabase student whitelist

The app uses a **`students`** table in Supabase for authorized student IDs. Without this table and Supabase env vars, student ID verification will not work.

In the Supabase SQL editor:

```sql
CREATE TABLE IF NOT EXISTS students (
  matricula BIGINT PRIMARY KEY,
  nombre_abr TEXT,
  cve_nivel TEXT,
  cve_programa TEXT,
  cve_departamento TEXT,
  activo BOOLEAN DEFAULT true
);

CREATE INDEX IF NOT EXISTS idx_students_activo ON students(activo);

-- Optional sample rows
-- INSERT INTO students (matricula, nombre_abr, activo) VALUES
-- (12345, 'Lastname Firstname', true),
-- (12346, 'Another Student', true);
```

Column names (`matricula`, `nombre_abr`, `activo`, …) match the CETYS roster / CSV format and are kept as-is.

Optional: to load the older full schema (users, rooms, blackouts, reservations in Supabase), run `supabase/migrations/` in order (`001`, `002`, `003`). The current app stores study rooms, reservations, and announcements in the browser (`localStorage`). The `students` table is the only required Supabase dependency for student ID checks.

### 4. Gmail for verification codes

1. Enable [2-step verification](https://myaccount.google.com/security) on a Gmail account.
2. Create an [App Password](https://myaccount.google.com/apppasswords) for Mail.
3. Set `GMAIL_USER`, `GMAIL_APP_PASSWORD`, and `GMAIL_FROM_NAME` in `.env.local`.

If Gmail credentials are unset, the app still runs in development mode: the verification code is logged on the server and no email is sent.

### 5. Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

- **Students**: home → pick a study room → pick a time slot → enter student ID → verify email code → confirm reservation.
- **Admin**: `/admin-login` with `ADMIN_USER` / `ADMIN_PASS`. Manage reservations, rooms, announcements, and the student list (including CSV upload).

## Student CSV format

Uploads need at least a `matricula` column. Optional: `nombre_abr` (or `nombre`), `cve_nivel`, `cve_programa`, `cve_departamento`, `activo`. Example:

```csv
matricula,nombre_abr,cve_nivel,cve_programa,cve_departamento,activo
13664,PÉREZ GARCÍA JUAN,PROF,LAE,ING,true
13665,LÓPEZ RODRÍGUEZ MARÍA,PREP,PREN,ECA,true
```

See `examples/students_example.csv`.

## Scripts

- `npm run dev` – development server
- `npm run build` – production build
- `npm run start` – production server
- `npm run test` – unit tests
- `npm run typecheck` – TypeScript check

## Project structure

- `src/app/` – pages (App Router)
- `src/app/api/` – API routes (verification, email, reservations, students, admin)
- `src/components/` – shared UI
- `src/lib/` – domain logic: `rooms.ts` (rooms, reservations, announcements in localStorage), `students.ts` (Supabase `students` table), `auth.ts`, `verification.ts`, schemas
- `supabase/migrations/` – optional full schema SQL

## Notes

- Study room / reservation data lives in `localStorage` for this demo; clearing site data resets it.
- Student whitelist data lives in Supabase and uses CETYS field names at the database boundary.
