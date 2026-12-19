import { NextRequest, NextResponse } from "next/server";
import { mapPgError, query, withTransaction } from "@/lib/db";
import { attendanceSaveSchema, parsePositiveInt } from "@/lib/validators";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const courseIdRaw = request.nextUrl.searchParams.get("course_id") ?? "";
    const sessionDate = request.nextUrl.searchParams.get("session_date")?.trim() ?? "";

    const courseId = parsePositiveInt(courseIdRaw);
    if (!courseId) {
      return NextResponse.json({ error: "A valid course_id is required." }, { status: 400 });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(sessionDate)) {
      return NextResponse.json(
        { error: "session_date must be in YYYY-MM-DD format." },
        { status: 400 }
      );
    }

    const sessionRes = await query<{
      session_id: number;
      course_id: number;
      session_date: string;
      topic: string | null;
    }>(
      `SELECT session_id, course_id, session_date::text AS session_date, topic
       FROM public.class_sessions
       WHERE course_id = $1 AND session_date = $2::date`,
      [courseId, sessionDate]
    );

    const existingSession = sessionRes.rows[0] ?? null;

    const rosterRes = await query<{
      student_id: number;
      roll_no: string;
      full_name: string;
      email: string | null;
      semester: number;
      status: "Present" | "Absent" | "Late" | null;
      remarks: string | null;
      marked_at: string | null;
    }>(
      existingSession
        ? `
          SELECT
            s.student_id,
            s.roll_no,
            s.full_name,
            s.email,
            s.semester,
            ar.status,
            ar.remarks,
            ar.marked_at::text AS marked_at
          FROM public.enrollments e
          JOIN public.students s ON s.student_id = e.student_id
          LEFT JOIN public.attendance_records ar
            ON ar.session_id = $2 AND ar.student_id = s.student_id
          WHERE e.course_id = $1
          ORDER BY s.roll_no ASC
        `
        : `
          SELECT
            s.student_id,
            s.roll_no,
            s.full_name,
            s.email,
            s.semester,
            NULL::varchar AS status,
            NULL::varchar AS remarks,
            NULL::text AS marked_at
          FROM public.enrollments e
          JOIN public.students s ON s.student_id = e.student_id
          WHERE e.course_id = $1
          ORDER BY s.roll_no ASC
        `,
      existingSession ? [courseId, existingSession.session_id] : [courseId]
    );

    return NextResponse.json({
      session: existingSession,
      roster: rosterRes.rows.map((r) => ({ ...r, semester: Number(r.semester) })),
    });
  } catch (error) {
    const mapped = mapPgError(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = attendanceSaveSchema.safeParse(body);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        { error: firstIssue?.message ?? "Invalid attendance payload." },
        { status: 400 }
      );
    }

    const { course_id, session_date, topic, records } = parsed.data;

    const result = await withTransaction(async (client) => {
      // Find or create the class_sessions row for (course_id, session_date)
      const sessionRes = await client.query<{
        session_id: number;
        course_id: number;
        session_date: string;
        topic: string | null;
        is_new: boolean;
      }>(
        `
        INSERT INTO public.class_sessions (course_id, session_date, topic)
        VALUES ($1, $2::date, $3)
        ON CONFLICT (course_id, session_date)
        DO UPDATE SET topic = COALESCE(EXCLUDED.topic, public.class_sessions.topic)
        RETURNING session_id, course_id, session_date::text AS session_date, topic, (xmax = 0) AS is_new
        `,
        [course_id, session_date, topic ?? null]
      );

      const session = sessionRes.rows[0];
      const studentIds = records.map((r) => r.student_id);
      const statuses = records.map((r) => r.status);
      const remarksList = records.map((r) => r.remarks ?? null);

      // Bulk upsert into attendance_records respecting UNIQUE (session_id, student_id)
      const upsertRes = await client.query(
        `
        INSERT INTO public.attendance_records (session_id, student_id, status, remarks, marked_at)
        SELECT $1::int, u.student_id, u.status, u.remarks, CURRENT_TIMESTAMP
        FROM UNNEST($2::int[], $3::varchar[], $4::varchar[]) AS u(student_id, status, remarks)
        ON CONFLICT (session_id, student_id)
        DO UPDATE SET
          status = EXCLUDED.status,
          remarks = EXCLUDED.remarks,
          marked_at = CURRENT_TIMESTAMP
        `,
        [session.session_id, studentIds, statuses, remarksList]
      );

      return {
        session: {
          session_id: session.session_id,
          course_id: session.course_id,
          session_date: session.session_date,
          topic: session.topic,
        },
        createdSession: session.is_new,
        savedCount: upsertRes.rowCount ?? records.length,
      };
    });

    return NextResponse.json(result, { status: result.createdSession ? 201 : 200 });
  } catch (error) {
    const mapped = mapPgError(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
