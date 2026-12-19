"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { ArrowLeft, BookOpen, CalendarClock, Mail, Hash, GraduationCap } from "lucide-react";
import { PageHeader, EmptyState, ErrorBanner, TableSkeleton } from "@/components/page-primitives";
import { RiskBadge, StatusPill } from "@/components/status-pill";
import type { StudentDetail } from "@/lib/types";
import { formatDate, formatPct } from "@/lib/utils";

export default function StudentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [data, setData] = useState<StudentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/students/${id}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load student details.");
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load student details.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  return (
    <div className="space-y-6">
      <Link
        href="/students"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to Students
      </Link>

      {error && <ErrorBanner message={error} onRetry={() => void loadDetail()} />}

      {loading ? (
        <TableSkeleton rows={5} cols={5} />
      ) : data ? (
        <>
          <PageHeader
            eyebrow={`Student Profile // ID #${data.student.student_id}`}
            title={data.student.full_name}
            description={`Detailed enrollment summary, per-course attendance rates, and full session history.`}
          />

          {/* Profile Meta Strip */}
          <div className="grid grid-cols-1 gap-4 rounded-2xl border border-border bg-surface-1 p-5 sm:grid-cols-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-2 text-muted-foreground">
                <Hash className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs text-muted-foreground">Roll Number</p>
                <p className="font-mono text-sm font-semibold text-foreground">
                  {data.student.roll_no}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-2 text-muted-foreground">
                <Mail className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Email Address</p>
                <p className="truncate text-sm font-medium text-foreground">
                  {data.student.email || "Not provided"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-2 text-muted-foreground">
                <GraduationCap className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs text-muted-foreground">Semester</p>
                <p className="text-sm font-semibold text-foreground tabular-nums">
                  Semester {data.student.semester}
                </p>
              </div>
            </div>
          </div>

          {/* Enrolled Courses */}
          <section className="space-y-3">
            <h2 className="text-base font-semibold tracking-tight text-foreground">
              Enrolled Courses & Attendance
            </h2>
            {data.courses.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="Not enrolled in any courses"
                description="Use Courses & Enrollments to enroll this student in courses."
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {data.courses.map((course) => (
                  <div
                    key={course.course_id}
                    className="flex flex-col justify-between rounded-2xl border border-border bg-surface-1 p-5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-md border border-border bg-surface-2 px-2 py-0.5 font-mono text-xs font-medium text-foreground">
                          {course.course_code}
                        </span>
                        <RiskBadge percentage={course.attendance_pct} />
                      </div>
                      <h3 className="mt-3 text-sm font-semibold text-foreground">
                        {course.course_title}
                      </h3>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {course.credit_hours} credit hr(s) · Enrolled {formatDate(course.enrolled_on)}
                      </p>
                    </div>
                    <div className="mt-4 border-t border-border pt-3">
                      <div className="flex items-baseline justify-between">
                        <span className="text-xs text-muted-foreground">
                          (Present + Late) / Total
                        </span>
                        <span className="font-mono text-lg font-semibold tabular-nums text-foreground">
                          {formatPct(course.attendance_pct)}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center gap-2 font-mono text-[11px] tabular-nums">
                        <span className="text-emerald-700 dark:text-emerald-400">
                          P: {course.present_count}
                        </span>
                        <span className="text-amber-700 dark:text-amber-400">
                          L: {course.late_count}
                        </span>
                        <span className="text-rose-700 dark:text-rose-400">
                          A: {course.absent_count}
                        </span>
                        <span className="ml-auto text-muted-foreground">
                          Total: {course.total_marked}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Attendance History Table */}
          <section className="space-y-3">
            <h2 className="text-base font-semibold tracking-tight text-foreground">
              Session History
            </h2>
            {data.history.length === 0 ? (
              <EmptyState
                icon={CalendarClock}
                title="No attendance records yet"
                description="Once attendance is marked for a session, it will appear here chronologically."
              />
            ) : (
              <div className="overflow-hidden rounded-2xl border border-border bg-surface-1">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border bg-surface-2/60 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      <tr>
                        <th className="px-5 py-3">Date</th>
                        <th className="px-5 py-3">Course</th>
                        <th className="px-5 py-3">Topic</th>
                        <th className="px-5 py-3">Status</th>
                        <th className="px-5 py-3">Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {data.history.map((item) => (
                        <tr key={item.attendance_id} className="hover:bg-surface-2/40">
                          <td className="px-5 py-3.5 text-xs tabular-nums text-foreground whitespace-nowrap">
                            {formatDate(item.session_date)}
                          </td>
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            <span className="rounded-md border border-border bg-surface-2 px-2 py-0.5 font-mono text-xs font-medium text-foreground">
                              {item.course_code}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-foreground">
                            {item.topic || item.course_title}
                          </td>
                          <td className="px-5 py-3.5">
                            <StatusPill status={item.status} />
                          </td>
                          <td className="px-5 py-3.5 text-xs text-muted-foreground">
                            {item.remarks || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
