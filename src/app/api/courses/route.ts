import { NextRequest, NextResponse } from "next/server";
import { mapPgError, query } from "@/lib/db";
import { courseCreateSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const result = await query<{
      course_id: number;
      course_code: string;
      course_title: string;
      credit_hours: number;
      enrolled_count: string;
      sessions_count: string;
    }>(`
      SELECT
        c.course_id,
        c.course_code,
        c.course_title,
        c.credit_hours,
        COALESCE(e.cnt, 0)::text AS enrolled_count,
        COALESCE(cs.cnt, 0)::text AS sessions_count
      FROM public.courses c
      LEFT JOIN (
        SELECT course_id, COUNT(*) AS cnt
        FROM public.enrollments
        GROUP BY course_id
      ) e ON e.course_id = c.course_id
      LEFT JOIN (
        SELECT course_id, COUNT(*) AS cnt
        FROM public.class_sessions
        GROUP BY course_id
      ) cs ON cs.course_id = c.course_id
      ORDER BY c.course_code ASC
    `);

    return NextResponse.json({
      courses: result.rows.map((row) => ({
        course_id: row.course_id,
        course_code: row.course_code,
        course_title: row.course_title,
        credit_hours: Number(row.credit_hours),
        enrolled_count: Number(row.enrolled_count),
        sessions_count: Number(row.sessions_count),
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
    const parsed = courseCreateSchema.safeParse(body);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        {
          error: firstIssue?.message ?? "Invalid course data.",
          field: firstIssue?.path?.[0],
        },
        { status: 400 }
      );
    }

    const { course_code, course_title, credit_hours } = parsed.data;
    const result = await query<{
      course_id: number;
      course_code: string;
      course_title: string;
      credit_hours: number;
    }>(
      `INSERT INTO public.courses (course_code, course_title, credit_hours)
       VALUES ($1, $2, $3)
       RETURNING course_id, course_code, course_title, credit_hours`,
      [course_code, course_title, credit_hours]
    );

    return NextResponse.json({ course: result.rows[0] }, { status: 201 });
  } catch (error) {
    const mapped = mapPgError(error);
    return NextResponse.json(
      { error: mapped.message, field: mapped.field },
      { status: mapped.status }
    );
  }
}
