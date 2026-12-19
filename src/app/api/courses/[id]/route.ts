import { NextRequest, NextResponse } from "next/server";
import { mapPgError, query } from "@/lib/db";
import { courseUpdateSchema, parsePositiveInt } from "@/lib/validators";

export const dynamic = "force-dynamic";

export async function PATCH(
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
    const parsed = courseUpdateSchema.safeParse(body);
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

    const fields: string[] = [];
    const values: unknown[] = [];

    if (parsed.data.course_code !== undefined) {
      values.push(parsed.data.course_code);
      fields.push(`course_code = $${values.length}`);
    }
    if (parsed.data.course_title !== undefined) {
      values.push(parsed.data.course_title);
      fields.push(`course_title = $${values.length}`);
    }
    if (parsed.data.credit_hours !== undefined) {
      values.push(parsed.data.credit_hours);
      fields.push(`credit_hours = $${values.length}`);
    }

    values.push(courseId);
    const result = await query<{
      course_id: number;
      course_code: string;
      course_title: string;
      credit_hours: number;
    }>(
      `UPDATE public.courses
       SET ${fields.join(", ")}
       WHERE course_id = $${values.length}
       RETURNING course_id, course_code, course_title, credit_hours`,
      values
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: "Course not found." }, { status: 404 });
    }

    return NextResponse.json({ course: result.rows[0] });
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
    const courseId = parsePositiveInt(id);
    if (!courseId) {
      return NextResponse.json({ error: "Invalid course ID." }, { status: 400 });
    }

    const result = await query<{ course_id: number }>(
      `DELETE FROM public.courses WHERE course_id = $1 RETURNING course_id`,
      [courseId]
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: "Course not found." }, { status: 404 });
    }

    return NextResponse.json({ deleted: true, course_id: courseId });
  } catch (error) {
    const mapped = mapPgError(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
