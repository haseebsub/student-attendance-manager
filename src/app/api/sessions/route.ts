import { NextRequest, NextResponse } from "next/server";
import { mapPgError, query } from "@/lib/db";
import { parsePositiveInt, sessionCreateSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const courseIdRaw = request.nextUrl.searchParams.get("course_id")?.trim() ?? "";
    const fromDate = request.nextUrl.searchParams.get("from")?.trim() ?? "";
    const toDate = request.nextUrl.searchParams.get("to")?.trim() ?? "";

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (courseIdRaw.length > 0) {
      const courseId = parsePositiveInt(courseIdRaw);
      if (!courseId) {
        return NextResponse.json({ error: "Invalid course_id." }, { status: 400 });
      }
      params.push(courseId);
      conditions.push(`cs.course_id = $${params.length}`);
    }

    if (fromDate.length > 0) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
        return NextResponse.json({ error: "Invalid from date." }, { status: 400 });
      }
      params.push(fromDate);
      conditions.push(`cs.session_date >= $${params.length}::date`);
    }

    if (toDate.length > 0) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
        return NextResponse.json({ error: "Invalid to date." }, { status: 400 });
      }
      params.push(toDate);
      conditions.push(`cs.session_date <= $${params.length}::date`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const result = await query<{
      session_id: number;
      course_id: number;
      course_code: string;
      course_title: string;
      session_date: string;
      topic: string | null;
      present_count: string;
      late_count: string;
      absent_count: string;
      total_marked: string;
    }>(
      `
      SELECT
        cs.session_id,
        cs.course_id,
        c.course_code,
        c.course_title,
        cs.session_date::text AS session_date,
        cs.topic,
        COUNT(*) FILTER (WHERE ar.status = 'Present')::text AS present_count,
        COUNT(*) FILTER (WHERE ar.status = 'Late')::text AS late_count,
        COUNT(*) FILTER (WHERE ar.status = 'Absent')::text AS absent_count,
        COUNT(ar.attendance_id)::text AS total_marked
      FROM public.class_sessions cs
      JOIN public.courses c ON c.course_id = cs.course_id
      LEFT JOIN public.attendance_records ar ON ar.session_id = cs.session_id
      ${whereClause}
      GROUP BY cs.session_id, c.course_code, c.course_title
      ORDER BY cs.session_date DESC, cs.session_id DESC
      `,
      params
    );

    return NextResponse.json({
      sessions: result.rows.map((row) => ({
        session_id: row.session_id,
        course_id: row.course_id,
        course_code: row.course_code,
        course_title: row.course_title,
        session_date: row.session_date,
        topic: row.topic,
        present_count: Number(row.present_count),
        late_count: Number(row.late_count),
        absent_count: Number(row.absent_count),
        total_marked: Number(row.total_marked),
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
    const parsed = sessionCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid session data." },
        { status: 400 }
      );
    }

    const { course_id, session_date, topic } = parsed.data;
    const result = await query<{
      session_id: number;
      course_id: number;
      session_date: string;
      topic: string | null;
    }>(
      `INSERT INTO public.class_sessions (course_id, session_date, topic)
       VALUES ($1, $2::date, $3)
       RETURNING session_id, course_id, session_date::text AS session_date, topic`,
      [course_id, session_date, topic]
    );

    return NextResponse.json({ session: result.rows[0] }, { status: 201 });
  } catch (error) {
    const mapped = mapPgError(error);
    return NextResponse.json(
      { error: mapped.message, field: mapped.field },
      { status: mapped.status }
    );
  }
}
