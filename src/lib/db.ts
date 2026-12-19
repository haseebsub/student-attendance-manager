import { Pool, type PoolClient, type QueryResultRow } from "pg";

declare global {
  var __pgPool: Pool | undefined;
}

function getDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url || !url.trim()) {
    throw new Error(
      "DATABASE_URL is not configured. Set DATABASE_URL in .env.local pointing to your PostgreSQL student_attandance_db database."
    );
  }
  return url;
}

export function getPool(): Pool {
  if (!global.__pgPool) {
    global.__pgPool = new Pool({
      connectionString: getDatabaseUrl(),
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
  }
  return global.__pgPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<{ rows: T[]; rowCount: number | null }> {
  const pool = getPool();
  const result = await pool.query<T>(text, params);
  return { rows: result.rows, rowCount: result.rowCount };
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export interface ApiPgError {
  status: number;
  message: string;
  field?: string;
  code?: string;
}

interface PgErrorShape {
  code?: string;
  constraint?: string;
  detail?: string;
  message?: string;
}

export function mapPgError(error: unknown): ApiPgError {
  const err = error as PgErrorShape | undefined;
  const code = err?.code;
  const constraint = err?.constraint ?? "";

  if (code === "23505") {
    if (constraint === "students_roll_no_key") {
      return {
        status: 409,
        field: "roll_no",
        code,
        message: "A student with this roll number already exists.",
      };
    }
    if (constraint === "students_email_key") {
      return {
        status: 409,
        field: "email",
        code,
        message: "A student with this email address already exists.",
      };
    }
    if (constraint === "courses_course_code_key") {
      return {
        status: 409,
        field: "course_code",
        code,
        message: "A course with this course code already exists.",
      };
    }
    if (constraint === "class_sessions_course_id_session_date_key") {
      return {
        status: 409,
        field: "session_date",
        code,
        message: "A class session already exists for this course on the selected date.",
      };
    }
    if (constraint === "enrollments_pkey") {
      return {
        status: 409,
        code,
        message: "One or more selected students are already enrolled in this course.",
      };
    }
    if (constraint === "attendance_records_session_id_student_id_key") {
      return {
        status: 409,
        code,
        message: "An attendance record already exists for this student in this session.",
      };
    }
    return {
      status: 409,
      code,
      message: "This record violates a unique constraint.",
    };
  }

  if (code === "23514") {
    if (constraint === "students_semester_check") {
      return {
        status: 400,
        field: "semester",
        code,
        message: "Semester must be an integer between 1 and 8.",
      };
    }
    if (constraint === "courses_credit_hours_check") {
      return {
        status: 400,
        field: "credit_hours",
        code,
        message: "Credit hours must be greater than 0.",
      };
    }
    if (constraint === "attendance_records_status_check") {
      return {
        status: 400,
        field: "status",
        code,
        message: "Status must be Present, Absent, or Late.",
      };
    }
    return {
      status: 400,
      code,
      message: "One or more values failed database constraint validation.",
    };
  }

  if (code === "23503") {
    return {
      status: 400,
      code,
      message: "Referenced record does not exist.",
    };
  }

  if (code === "22P02") {
    return {
      status: 400,
      code,
      message: "Invalid input syntax provided.",
    };
  }

  if (code === "ECONNREFUSED" || code === "ENOTFOUND" || code === "28P01" || code === "3D000") {
    const dbMsg =
      code === "3D000"
        ? "Database 'student_attandance_db' was not found on the PostgreSQL server."
        : code === "28P01"
          ? "PostgreSQL authentication failed. Check DATABASE_URL in .env.local."
          : "Unable to connect to PostgreSQL. Verify the server is running and DATABASE_URL is correct in .env.local.";
    return {
      status: 503,
      code,
      message: dbMsg,
    };
  }

  const fallbackMsg = err?.message ?? "An unexpected database error occurred.";
  if (fallbackMsg.includes("DATABASE_URL is not configured")) {
    return { status: 503, message: fallbackMsg };
  }

  return {
    status: 500,
    code,
    message: "An unexpected database error occurred.",
  };
}
