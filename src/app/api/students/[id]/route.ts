import { NextRequest, NextResponse } from "next/server";
import { mapPgError, query } from "@/lib/db";
import { parsePositiveInt, studentUpdateSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const studentId = parsePositiveInt(id);
    if (!studentId) {
      return NextResponse.json({ error: "Invalid student ID." }, { status: 400 });
    }

    const studentRes = await query<{
      student_id: number;
      roll_no: string;
      full_name: string;
      email: string | null;
      semester: number;
      created_at: string;
    }>(
      `SELECT student_id, roll_no, full_name, email, semester, created_at::text AS created_at
       FROM public.students
       WHERE student_id = $1`,
      [studentId]
    );

    if (studentRes.rows.length === 0) {
      return NextResponse.json({ error: "Student not found." }, { status: 404 });
    }

    const [coursesRes, historyRes] = await Promise.all([
      query<{
        course_id: number;
        course_code: string;
        course_title: string;
        credit_hours: number;
        enrolled_on: string;
        present_count: string;
        late_count: string;
        absent_count: string;
        total_marked: string;
        attendance_pct: string | null;
      }>(
        `
        SELECT
          c.course_id,
          c.course_code,
          c.course_title,
          c.credit_hours,
          e.enrolled_on::text AS enrolled_on,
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
        JOIN public.courses c ON c.course_id = e.course_id
        LEFT JOIN public.class_sessions cs ON cs.course_id = c.course_id
        LEFT JOIN public.attendance_records ar
          ON ar.session_id = cs.session_id AND ar.student_id = e.student_id
        WHERE e.student_id = $1
        GROUP BY c.course_id, c.course_code, c.course_title, c.credit_hours, e.enrolled_on
        ORDER BY c.course_code ASC
        `,
        [studentId]
      ),
      query<{
        attendance_id: number;
        session_id: number;
        session_date: string;
        topic: string | null;
        course_code: string;
        course_title: string;
        status: "Present" | "Absent" | "Late";
        remarks: string | null;
        marked_at: string;
      }>(
        `
        SELECT
          ar.attendance_id,
          ar.session_id,
          cs.session_date::text AS session_date,
          cs.topic,
          c.course_code,
          c.course_title,
          ar.status,
          ar.remarks,
          ar.marked_at::text AS marked_at
        FROM public.attendance_records ar
        JOIN public.class_sessions cs ON cs.session_id = ar.session_id
        JOIN public.courses c ON c.course_id = cs.course_id
        WHERE ar.student_id = $1
        ORDER BY cs.session_date DESC, ar.marked_at DESC
        `,
        [studentId]
      ),
    ]);

    return NextResponse.json({
      student: {
        ...studentRes.rows[0],
        semester: Number(studentRes.rows[0].semester),
      },
      courses: coursesRes.rows.map((row) => ({
        course_id: row.course_id,
        course_code: row.course_code,
        course_title: row.course_title,
        credit_hours: Number(row.credit_hours),
        enrolled_on: row.enrolled_on,
        present_count: Number(row.present_count),
        late_count: Number(row.late_count),
        absent_count: Number(row.absent_count),
        total_marked: Number(row.total_marked),
        attendance_pct: row.attendance_pct !== null ? Number(row.attendance_pct) : null,
      })),
      history: historyRes.rows,
    });
  } catch (error) {
    const mapped = mapPgError(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const studentId = parsePositiveInt(id);
    if (!studentId) {
      return NextResponse.json({ error: "Invalid student ID." }, { status: 400 });
    }

    const body = await request.json();
    const parsed = studentUpdateSchema.safeParse(body);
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

    const fields: string[] = [];
    const values: unknown[] = [];

    if (parsed.data.roll_no !== undefined) {
      values.push(parsed.data.roll_no);
      fields.push(`roll_no = $${values.length}`);
    }
    if (parsed.data.full_name !== undefined) {
      values.push(parsed.data.full_name);
      fields.push(`full_name = $${values.length}`);
    }
    if (parsed.data.email !== undefined) {
      values.push(parsed.data.email);
      fields.push(`email = $${values.length}`);
    }
    if (parsed.data.semester !== undefined) {
      values.push(parsed.data.semester);
      fields.push(`semester = $${values.length}`);
    }

    values.push(studentId);
    const result = await query<{
      student_id: number;
      roll_no: string;
      full_name: string;
      email: string | null;
      semester: number;
      created_at: string;
    }>(
      `UPDATE public.students
       SET ${fields.join(", ")}
       WHERE student_id = $${values.length}
       RETURNING student_id, roll_no, full_name, email, semester, created_at::text AS created_at`,
      values
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: "Student not found." }, { status: 404 });
    }

    return NextResponse.json({ student: result.rows[0] });
  } catch (error) {
    const mapped = mapPgError(error);
    return NextResponse.json(
      { error: mapped.message, field: mapped.field },
      { status: mapped.status }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const studentId = parsePositiveInt(id);
    if (!studentId) {
      return NextResponse.json({ error: "Invalid student ID." }, { status: 400 });
    }

    const result = await query<{ student_id: number }>(
      `DELETE FROM public.students WHERE student_id = $1 RETURNING student_id`,
      [studentId]
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: "Student not found." }, { status: 404 });
    }

    return NextResponse.json({ deleted: true, student_id: studentId });
  } catch (error) {
    const mapped = mapPgError(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
