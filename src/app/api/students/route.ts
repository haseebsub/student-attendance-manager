import { NextRequest, NextResponse } from "next/server";
import { mapPgError, query } from "@/lib/db";
import { studentCreateSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const search = request.nextUrl.searchParams.get("search")?.trim() ?? "";
    const semesterRaw = request.nextUrl.searchParams.get("semester")?.trim() ?? "";

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (search.length > 0) {
      params.push(`%${search}%`);
      const idx = params.length;
      conditions.push(
        `(s.roll_no ILIKE $${idx} OR s.full_name ILIKE $${idx} OR COALESCE(s.email, '') ILIKE $${idx})`
      );
    }

    if (semesterRaw.length > 0) {
      const sem = Number(semesterRaw);
      if (Number.isInteger(sem) && sem >= 1 && sem <= 8) {
        params.push(sem);
        conditions.push(`s.semester = $${params.length}`);
      } else {
        return NextResponse.json(
          { error: "Semester filter must be between 1 and 8." },
          { status: 400 }
        );
      }
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const result = await query<{
      student_id: number;
      roll_no: string;
      full_name: string;
      email: string | null;
      semester: number;
      created_at: string;
      enrolled_courses_count: string;
      attendance_pct: string | null;
    }>(
      `
      SELECT
        s.student_id,
        s.roll_no,
        s.full_name,
        s.email,
        s.semester,
        s.created_at::text AS created_at,
        COALESCE(ec.cnt, 0)::text AS enrolled_courses_count,
        att.attendance_pct::text AS attendance_pct
      FROM public.students s
      LEFT JOIN (
        SELECT student_id, COUNT(*) AS cnt
        FROM public.enrollments
        GROUP BY student_id
      ) ec ON ec.student_id = s.student_id
      LEFT JOIN (
        SELECT
          student_id,
          ROUND(
            (COUNT(*) FILTER (WHERE status IN ('Present', 'Late'))::numeric
              / NULLIF(COUNT(*), 0)::numeric) * 100,
            2
          ) AS attendance_pct
        FROM public.attendance_records
        GROUP BY student_id
      ) att ON att.student_id = s.student_id
      ${whereClause}
      ORDER BY s.roll_no ASC
      `,
      params
    );

    return NextResponse.json({
      students: result.rows.map((row) => ({
        student_id: row.student_id,
        roll_no: row.roll_no,
        full_name: row.full_name,
        email: row.email,
        semester: Number(row.semester),
        created_at: row.created_at,
        enrolled_courses_count: Number(row.enrolled_courses_count),
        attendance_pct: row.attendance_pct !== null ? Number(row.attendance_pct) : null,
      })),
    });
  } catch (error) {
    const mapped = mapPgError(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = studentCreateSchema.safeParse(body);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        {
          error: firstIssue?.message ?? "Invalid student data.",
          field: firstIssue?.path?.[0],
        },
        { status: 400 }
      );
    }

    const { roll_no, full_name, email, semester } = parsed.data;
    const result = await query<{
      student_id: number;
      roll_no: string;
      full_name: string;
      email: string | null;
      semester: number;
      created_at: string;
    }>(
      `INSERT INTO public.students (roll_no, full_name, email, semester)
       VALUES ($1, $2, $3, $4)
       RETURNING student_id, roll_no, full_name, email, semester, created_at::text AS created_at`,
      [roll_no, full_name, email, semester]
    );

    return NextResponse.json({ student: result.rows[0] }, { status: 201 });
  } catch (error) {
    const mapped = mapPgError(error);
    return NextResponse.json(
      { error: mapped.message, field: mapped.field },
      { status: mapped.status }
    );
  }
}
