import { NextRequest, NextResponse } from "next/server";
import { mapPgError, query, withTransaction } from "@/lib/db";
import { parsePositiveInt } from "@/lib/validators";
import { z } from "zod";

export const dynamic = "force-dynamic";

const studentIdsSchema = z.object({
  student_ids: z.array(z.coerce.number().int().positive()).min(1, "Select at least one student."),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const courseId = parsePositiveInt(id);
    if (!courseId) {
      return NextResponse.json({ error: "Invalid course ID." }, { status: 400 });
    }

    const courseCheck = await query<{
      course_id: number;
      course_code: string;
      course_title: string;
      credit_hours: number;
    }>(
      `SELECT course_id, course_code, course_title, credit_hours
       FROM public.courses WHERE course_id = $1`,
      [courseId]
    );

    if (courseCheck.rows.length === 0) {
      return NextResponse.json({ error: "Course not found." }, { status: 404 });
    }

    const [enrolledRes, availableRes] = await Promise.all([
      query<{
        student_id: number;
        roll_no: string;
        full_name: string;
        email: string | null;
        semester: number;
        enrolled_on: string;
      }>(
        `
        SELECT
          s.student_id,
          s.roll_no,
          s.full_name,
          s.email,
          s.semester,
          e.enrolled_on::text AS enrolled_on
        FROM public.enrollments e
        JOIN public.students s ON s.student_id = e.student_id
        WHERE e.course_id = $1
        ORDER BY s.roll_no ASC
        `,
        [courseId]
      ),
      query<{
        student_id: number;
        roll_no: string;
        full_name: string;
        email: string | null;
        semester: number;
      }>(
        `
        SELECT s.student_id, s.roll_no, s.full_name, s.email, s.semester
        FROM public.students s
        WHERE NOT EXISTS (
          SELECT 1 FROM public.enrollments e
          WHERE e.course_id = $1 AND e.student_id = s.student_id
        )
        ORDER BY s.semester ASC, s.roll_no ASC
        `,
        [courseId]
      ),
    ]);

    return NextResponse.json({
      course: courseCheck.rows[0],
      enrolled: enrolledRes.rows.map((r) => ({ ...r, semester: Number(r.semester) })),
      available: availableRes.rows.map((r) => ({ ...r, semester: Number(r.semester) })),
    });
  } catch (error) {
    const mapped = mapPgError(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const courseId = parsePositiveInt(id);
    if (!courseId) {
      return NextResponse.json({ error: "Invalid course ID." }, { status: 400 });
    }

    const body = await request.json();
    const parsed = studentIdsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid student selection." },
        { status: 400 }
      );
    }

    const uniqueIds = Array.from(new Set(parsed.data.student_ids));
    const inserted = await withTransaction(async (client) => {
      const res = await client.query<{ student_id: number }>(
        `INSERT INTO public.enrollments (student_id, course_id)
         SELECT unnest($1::int[]), $2::int
         ON CONFLICT (student_id, course_id) DO NOTHING
         RETURNING student_id`,
        [uniqueIds, courseId]
      );
      return res.rowCount ?? 0;
    });

    return NextResponse.json({ enrolledCount: inserted }, { status: 201 });
  } catch (error) {
    const mapped = mapPgError(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const courseId = parsePositiveInt(id);
    if (!courseId) {
      return NextResponse.json({ error: "Invalid course ID." }, { status: 400 });
    }

    const body = await request.json();
    const parsed = studentIdsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid student selection." },
        { status: 400 }
      );
    }

    const uniqueIds = Array.from(new Set(parsed.data.student_ids));
    const deleted = await withTransaction(async (client) => {
      const res = await client.query(
        `DELETE FROM public.enrollments
         WHERE course_id = $1 AND student_id = ANY($2::int[])`,
        [courseId, uniqueIds]
      );
      return res.rowCount ?? 0;
    });

    return NextResponse.json({ unenrolledCount: deleted });
  } catch (error) {
    const mapped = mapPgError(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
