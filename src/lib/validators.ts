import { z } from "zod";

export const attendanceStatusSchema = z.enum(["Present", "Absent", "Late"]);
export type AttendanceStatus = z.infer<typeof attendanceStatusSchema>;

export const studentCreateSchema = z.object({
  roll_no: z
    .string()
    .trim()
    .min(1, "Roll number is required.")
    .max(30, "Roll number must be 30 characters or fewer."),
  full_name: z
    .string()
    .trim()
    .min(1, "Full name is required.")
    .max(120, "Full name must be 120 characters or fewer."),
  email: z
    .string()
    .trim()
    .max(150, "Email must be 150 characters or fewer.")
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null))
    .refine(
      (v) => v === null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
      "Please enter a valid email address."
    ),
  semester: z.coerce
    .number()
    .int("Semester must be a whole number.")
    .min(1, "Semester must be between 1 and 8.")
    .max(8, "Semester must be between 1 and 8."),
});

export const studentUpdateSchema = studentCreateSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  "At least one field must be provided for update."
);

export const courseCreateSchema = z.object({
  course_code: z
    .string()
    .trim()
    .min(1, "Course code is required.")
    .max(20, "Course code must be 20 characters or fewer.")
    .transform((v) => v.toUpperCase()),
  course_title: z
    .string()
    .trim()
    .min(1, "Course title is required.")
    .max(120, "Course title must be 120 characters or fewer."),
  credit_hours: z.coerce
    .number()
    .int("Credit hours must be a whole number.")
    .min(1, "Credit hours must be greater than 0.")
    .max(32767, "Credit hours value is too large."),
});

export const courseUpdateSchema = courseCreateSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  "At least one field must be provided for update."
);

export const enrollmentBulkSchema = z.object({
  course_id: z.coerce.number().int().positive("A valid course is required."),
  student_ids: z
    .array(z.coerce.number().int().positive())
    .min(1, "Select at least one student."),
});

export const sessionCreateSchema = z.object({
  course_id: z.coerce.number().int().positive("Course is required."),
  session_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Session date must be in YYYY-MM-DD format."),
  topic: z
    .string()
    .trim()
    .max(200, "Topic must be 200 characters or fewer.")
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const sessionUpdateSchema = z
  .object({
    session_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Session date must be in YYYY-MM-DD format.")
      .optional(),
    topic: z
      .string()
      .trim()
      .max(200, "Topic must be 200 characters or fewer.")
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
  })
  .refine((d) => Object.keys(d).length > 0, "At least one field must be provided.");

export const attendanceSaveSchema = z.object({
  course_id: z.coerce.number().int().positive("Course is required."),
  session_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Session date must be in YYYY-MM-DD format."),
  topic: z
    .string()
    .trim()
    .max(200, "Topic must be 200 characters or fewer.")
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  records: z
    .array(
      z.object({
        student_id: z.coerce.number().int().positive(),
        status: attendanceStatusSchema,
        remarks: z
          .string()
          .trim()
          .max(255, "Remarks must be 255 characters or fewer.")
          .optional()
          .nullable()
          .transform((v) => (v && v.length > 0 ? v : null)),
      })
    )
    .min(1, "No attendance records to save."),
});

export function parsePositiveInt(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  if (!Number.isSafeInteger(n) || n <= 0) return null;
  return n;
}
