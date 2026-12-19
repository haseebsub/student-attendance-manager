import { NextRequest, NextResponse } from "next/server";
import { mapPgError, query } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const courseCode = request.nextUrl.searchParams.get("course_code")?.trim() || null;

    const [
      countsRes,
      rateRes,
      lowAttendanceAllRes,
      lowAttendanceFilteredRes,
      coursesRes,
      recentSessionsRes,
    ] = await Promise.all([
      query<{
        total_students: string;
        total_courses: string;
        total_sessions: string;
      }>(`
        SELECT
          (SELECT COUNT(*) FROM public.students)::text AS total_students,
          (SELECT COUNT(*) FROM public.courses)::text AS total_courses,
          (SELECT COUNT(*) FROM public.class_sessions)::text AS total_sessions
      `),
      query<{ attendance_rate: string | null }>(`
        SELECT
          ROUND(
            (COUNT(*) FILTER (WHERE status IN ('Present', 'Late'))::numeric
              / NULLIF(COUNT(*), 0)::numeric) * 100,
            2
          )::text AS attendance_rate
        FROM public.attendance_records
      `),
      query<{ total_alerts: string }>(`
        SELECT COUNT(*)::text AS total_alerts
        FROM public.low_attendance_students
      `),
      courseCode
        ? query<{
            roll_no: string;
            full_name: string;
            course_code: string;
            attendance_pct: string;
          }>(
            `SELECT roll_no, full_name, course_code, attendance_pct::text
             FROM public.low_attendance_students
             WHERE course_code = $1
             ORDER BY attendance_pct ASC, roll_no ASC`,
            [courseCode]
          )
        : query<{
            roll_no: string;
            full_name: string;
            course_code: string;
            attendance_pct: string;
          }>(
            `SELECT roll_no, full_name, course_code, attendance_pct::text
             FROM public.low_attendance_students
             ORDER BY attendance_pct ASC, roll_no ASC`
          ),
      query<{ course_id: number; course_code: string; course_title: string }>(`
        SELECT course_id, course_code, course_title
        FROM public.courses
        ORDER BY course_code ASC
      `),
      query<{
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
      }>(`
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
        GROUP BY cs.session_id, c.course_code, c.course_title
        ORDER BY cs.session_date DESC, cs.session_id DESC
        LIMIT 8
      `),
    ]);

    const counts = countsRes.rows[0];
    const rateStr = rateRes.rows[0]?.attendance_rate;

    return NextResponse.json({
      kpis: {
        totalStudents: Number(counts?.total_students ?? 0),
        totalCourses: Number(counts?.total_courses ?? 0),
        totalSessions: Number(counts?.total_sessions ?? 0),
        overallAttendanceRate: rateStr !== null && rateStr !== undefined ? Number(rateStr) : null,
        lowAttendanceCount: Number(lowAttendanceAllRes.rows[0]?.total_alerts ?? 0),
      },
      lowAttendance: lowAttendanceFilteredRes.rows.map((row) => ({
        roll_no: row.roll_no,
        full_name: row.full_name,
        course_code: row.course_code,
        attendance_pct: Number(row.attendance_pct),
      })),
      courses: coursesRes.rows,
      recentSessions: recentSessionsRes.rows.map((row) => ({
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
