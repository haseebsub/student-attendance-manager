import { NextRequest, NextResponse } from "next/server";
import { mapPgError, query } from "@/lib/db";
import { parsePositiveInt, sessionUpdateSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const sessionId = parsePositiveInt(id);
    if (!sessionId) {
      return NextResponse.json({ error: "Invalid session ID." }, { status: 400 });
    }

    const body = await request.json();
    const parsed = sessionUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid session data." },
        { status: 400 }
      );
    }

    const fields: string[] = [];
    const values: unknown[] = [];

    if (parsed.data.session_date !== undefined) {
      values.push(parsed.data.session_date);
      fields.push(`session_date = $${values.length}::date`);
    }
    if (parsed.data.topic !== undefined) {
      values.push(parsed.data.topic);
      fields.push(`topic = $${values.length}`);
    }

    values.push(sessionId);
    const result = await query<{
      session_id: number;
      course_id: number;
      session_date: string;
      topic: string | null;
    }>(
      `UPDATE public.class_sessions
       SET ${fields.join(", ")}
       WHERE session_id = $${values.length}
       RETURNING session_id, course_id, session_date::text AS session_date, topic`,
      values
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: "Class session not found." }, { status: 404 });
    }

    return NextResponse.json({ session: result.rows[0] });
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
    const sessionId = parsePositiveInt(id);
    if (!sessionId) {
      return NextResponse.json({ error: "Invalid session ID." }, { status: 400 });
    }

    const result = await query<{ session_id: number }>(
      `DELETE FROM public.class_sessions WHERE session_id = $1 RETURNING session_id`,
      [sessionId]
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: "Class session not found." }, { status: 404 });
    }

    return NextResponse.json({ deleted: true, session_id: sessionId });
  } catch (error) {
    const mapped = mapPgError(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
