# AttendFlow — Student Attendance Management System

A full-stack Next.js (App Router), TypeScript, Tailwind CSS v4, and PostgreSQL (`pg`) application connected to your existing **`student_attandance_db`** database.

> **Schema Safety:** This app never drops, renames, or alters any existing tables, constraints, or views. All queries target the exact `public` schema objects: `students`, `courses`, `enrollments`, `class_sessions`, `attendance_records`, and the `low_attendance_students` view.

## Prerequisites
- Node.js 18+
- Running PostgreSQL instance with the `student_attandance_db` database restored from `studentAttendance.sql`

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Configure your PostgreSQL connection string:
   Copy `.env.example` to `.env.local` and set `DATABASE_URL`:
   ```env
   DATABASE_URL="postgresql://postgres:your_password@localhost:5432/student_attandance_db"
   ```

3. Run the development server:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

4. Production build:
   ```bash
   npm run build
   npm start
   ```

## Core Features
- **Dashboard (`/`)**: Live KPIs, Low Attendance Alerts (`< 75%`) queried directly from `public.low_attendance_students` with course filtering, and recent class sessions breakdown.
- **Take / Edit Attendance (`/attendance`)**: Select course & date to load existing records or start a new session, one-click `Present` / `Late` / `Absent` toggles, optional remarks, **Mark All Present** shortcut, and bulk upsert via `INSERT ... ON CONFLICT (session_id, student_id) DO UPDATE`.
- **Students (`/students` & `/students/[id]`)**: Full CRUD with search, semester filter (1–8), client & server validation, friendly unique constraint errors, cascade delete warnings, and per-student detail view.
- **Courses & Enrollments (`/courses`)**: Full CRUD for courses (`credit_hours > 0`, unique `course_code`), cascade delete warnings, and bulk enroll/unenroll manager protecting `(student_id, course_id)`.
- **Class Sessions (`/sessions`)**: Browse, filter, edit, and delete sessions with cascade warnings.
- **Reports & Export (`/reports`)**: Filterable by course, semester, and date range with `< 75%` risk badges and **Export to CSV**.
