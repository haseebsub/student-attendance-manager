import { NextRequest, NextResponse } from "next/server";
import { mapPgError, query } from "@/lib/db";
import { escapeCsvCell } from "@/lib/utils";
import { parsePositiveInt } from "@/lib/validators";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const courseIdRaw = request.nextUrl.searchParams.get("course_id")?.trim() ?? "";
    const semesterRaw = request.nextUrl.searchParams.get("semester")?.trim() ?? "";
    const fromDate = request.nextUrl.searchParams.get("from")?.trim() ?? "";
    const toDate = request.nextUrl.searchParams.get("to")?.trim() ?? "";
    const format = request.nextUrl.searchParams.get("format")?.trim() ?? "json";

    const whereConditions: string[] = [];
    const sessionJoinConditions: string[] = ["cs.course_id = c.course_id"];
    const params: unknown[] = [];

    if (fromDate.length > 0) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
        return NextResponse.json({ error: "Invalid from date." }, { status: 400 });
      }
      params.push(fromDate);
      sessionJoinConditions.push(`cs.session_date >= $${params.length}::date`);
    }

    if (toDate.length > 0) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
        return NextResponse.json({ error: "Invalid to date." }, { status: 400 });
      }
      params.push(toDate);
      sessionJoinConditions.push(`cs.session_date <= $${params.length}::date`);
    }

    if (courseIdRaw.length > 0) {
      const courseId = parsePositiveInt(courseIdRaw);
      if (!courseId) {
        return NextResponse.json({ error: "Invalid course_id." }, { status: 400 });
      }
      params.push(courseId);
      whereConditions.push(`c.course_id = $${params.length}`);
    }

    if (semesterRaw.length > 0) {
      const semester = Number(semesterRaw);
      if (!Number.isInteger(semester) || semester < 1 || semester > 8) {
        return NextResponse.json(
          { error: "Semester filter must be between 1 and 8." },
          { status: 400 }
        );
      }
      params.push(semester);
      whereConditions.push(`s.semester = $${params.length}`);
    }

    const whereClause =
      whereConditions.length > 0 ? `WHERE ${whereConditions.join(" AND ")}` : "";

    const result = await query<{
      student_id: number;
      roll_no: string;
      full_name: string;
      semester: number;
      course_id: number;
      course_code: string;
      course_title: string;
      present_count: string;
      late_count: string;
      absent_count: string;
      total_marked: string;
      attendance_pct: string | null;
    }>(
      `
      SELECT
        s.student_id,
        s.roll_no,
        s.full_name,
        s.semester,
        c.course_id,
        c.course_code,
        c.course_title,
        COUNT(*) FILTER (WHERE ar.status = 'Present')::text AS present_count,
        COUNT(*) FILTER (WHERE ar.status = 'Late')::text AS late_count,
        COUNT(*) FILTER (WHERE ar.status = 'Absent')::text AS absent_count,
        COUNT(ar.attendance_id)::text AS total_marked,
        ROUND(
          (COUNT(*) FILTER (WHERE ar.status IN ('Present', 'Late'))::numeric
            / NULLIF(COUNT(ar.attendance_id), 0)::numeric) * 100,
          2
        )::text AS attendance_pct
      FROM public.enrollments e
      JOIN public.students s ON s.student_id = e.student_id
      JOIN public.courses c ON c.course_id = e.course_id
      LEFT JOIN public.class_sessions cs ON ${sessionJoinConditions.join(" AND ")}
      LEFT JOIN public.attendance_records ar
        ON ar.session_id = cs.session_id AND ar.student_id = s.student_id
      ${whereClause}
      GROUP BY s.student_id, s.roll_no, s.full_name, s.semester, c.course_id, c.course_code, c.course_title
      ORDER BY c.course_code ASC, s.roll_no ASC
      `,
      params
    );

    const rows = result.rows.map((r) => ({
      student_id: r.student_id,
      roll_no: r.roll_no,
      full_name: r.full_name,
      semester: Number(r.semester),
      course_id: r.course_id,
      course_code: r.course_code,
      course_title: r.course_title,
      present_count: Number(r.present_count),
      late_count: Number(r.late_count),
      absent_count: Number(r.absent_count),
      total_marked: Number(r.total_marked),
      attendance_pct: r.attendance_pct !== null ? Number(r.attendance_pct) : null,
    }));

    if (format === "csv") {
      const header = [
        "Roll No",
        "Student Name",
        "Semester",
        "Course Code",
        "Course Title",
        "Present",
        "Late",
        "Absent",
        "Total Marked",
        "Attendance %",
        "Risk Status",
      ].join(",");

      const lines = rows.map((row) => {
        const risk =
          row.attendance_pct === null
            ? "No Data"
            : row.attendance_pct < 75
              ? "At Risk (<75%)"
              : "Satisfactory";
        return [
          escapeCsvCell(row.roll_no),
          escapeCsvCell(row.full_name),
          escapeCsvCell(row.semester),
          escapeCsvCell(row.course_code),
          escapeCsvCell(row.course_title),
          escapeCsvCell(row.present_count),
          escapeCsvCell(row.late_count),
          escapeCsvCell(row.absent_count),
          escapeCsvCell(row.total_marked),
          escapeCsvCell(row.attendance_pct !== null ? row.attendance_pct.toFixed(2) : ""),
          escapeCsvCell(risk),
        ].join(",");
      });

      const csvContent = [header, ...lines].join("\r\n");
      return new NextResponse(csvContent, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="attendance-report.csv"`,
        },
      });
    }

    return NextResponse.json({ rows });
  } catch (error) {
    const mapped = mapPgError(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
