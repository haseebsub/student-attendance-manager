"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Users,
  BookOpen,
  CalendarClock,
  TrendingUp,
  AlertTriangle,
  ClipboardCheck,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import { PageHeader, EmptyState, ErrorBanner } from "@/components/page-primitives";
import type { DashboardData } from "@/lib/types";
import { formatDate, formatPct } from "@/lib/utils";

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [selectedCourse, setSelectedCourse] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async (courseCode: string) => {
    setLoading(true);
    setError(null);
    try {
      const qs = courseCode ? `?course_code=${encodeURIComponent(courseCode)}` : "";
      const res = await fetch(`/api/dashboard${qs}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load dashboard.");
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard(selectedCourse);
  }, [selectedCourse, loadDashboard]);

  const kpis = data?.kpis;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Overview // Live PostgreSQL Telemetry"
        title="Attendance Dashboard"
        description="Monitor enrollment coverage, recent sessions, and students below the 75% attendance threshold."
        actions={
          <Link
            href="/attendance"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary-hover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            Take Attendance
          </Link>
        }
      />

      {error && (
        <ErrorBanner message={error} onRetry={() => void loadDashboard(selectedCourse)} />
      )}

      {/* 5 KPI Cards */}
      <section aria-label="Key metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard
          label="Total Students"
          value={loading && !kpis ? "—" : String(kpis?.totalStudents ?? 0)}
          sub="Registered in students"
          icon={Users}
          href="/students"
        />
        <KpiCard
          label="Total Courses"
          value={loading && !kpis ? "—" : String(kpis?.totalCourses ?? 0)}
          sub="Active catalog courses"
          icon={BookOpen}
          href="/courses"
        />
        <KpiCard
          label="Sessions Conducted"
          value={loading && !kpis ? "—" : String(kpis?.totalSessions ?? 0)}
          sub="Total class_sessions"
          icon={CalendarClock}
          href="/sessions"
        />
        <KpiCard
          label="Overall Attendance"
          value={
            loading && !kpis
              ? "—"
              : kpis?.overallAttendanceRate !== null && kpis?.overallAttendanceRate !== undefined
                ? formatPct(kpis.overallAttendanceRate)
                : "—"
          }
          sub="(Present + Late) / Marked"
          icon={TrendingUp}
          tone={
            kpis?.overallAttendanceRate !== null &&
            kpis?.overallAttendanceRate !== undefined &&
            kpis.overallAttendanceRate < 75
              ? "danger"
              : "positive"
          }
        />
        <KpiCard
          label="Low-Attendance Alerts"
          value={loading && !kpis ? "—" : String(kpis?.lowAttendanceCount ?? 0)}
          sub="Rows in view (< 75%)"
          icon={AlertTriangle}
          tone={(kpis?.lowAttendanceCount ?? 0) > 0 ? "danger" : "neutral"}
        />
      </section>

      {/* Asymmetric Bento Content Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Low Attendance Alerts (< 75%) */}
        <section className="flex flex-col rounded-2xl border border-border bg-surface-1 lg:col-span-6">
          <div className="flex flex-col gap-3 border-b border-border p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <AlertTriangle
                  className="h-4 w-4 text-rose-600 dark:text-rose-400"
                  aria-hidden="true"
                />
                <h2 className="text-base font-semibold tracking-tight text-foreground">
                  Low Attendance Alerts (&lt; 75%)
                </h2>
              </div>
              <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                Source: public.low_attendance_students
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="dashboard-course-filter" className="sr-only">
                Filter alerts by course
              </label>
              <select
                id="dashboard-course-filter"
                value={selectedCourse}
                onChange={(e) => setSelectedCourse(e.target.value)}
                className="h-9 rounded-lg border border-input bg-surface-2 px-3 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">All Courses</option>
                {(data?.courses ?? []).map((course) => (
                  <option key={course.course_id} value={course.course_code}>
                    {course.course_code} — {course.course_title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex-1 p-5">
            {loading && !data ? (
              <div className="space-y-3">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-12 animate-pulse rounded-xl bg-surface-2" />
                ))}
              </div>
            ) : (data?.lowAttendance?.length ?? 0) === 0 ? (
              <EmptyState
                icon={CheckCircle2}
                title="No low-attendance alerts"
                description={
                  selectedCourse
                    ? `Every marked student in ${selectedCourse} is at or above 75% attendance.`
                    : "Every marked student across all courses is meeting the 75% threshold."
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      <th className="pb-2.5 pr-3">Roll No</th>
                      <th className="pb-2.5 pr-3">Student</th>
                      <th className="pb-2.5 pr-3">Course</th>
                      <th className="pb-2.5 text-right">Attendance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data!.lowAttendance.map((row) => (
                      <tr
                        key={`${row.roll_no}-${row.course_code}`}
                        className="transition-colors hover:bg-surface-2/60"
                      >
                        <td className="py-3 pr-3 font-mono text-xs font-medium text-foreground">
                          {row.roll_no}
                        </td>
                        <td className="py-3 pr-3 font-medium text-foreground">{row.full_name}</td>
                        <td className="py-3 pr-3">
                          <span className="rounded-md border border-border bg-surface-2 px-2 py-0.5 font-mono text-xs text-foreground">
                            {row.course_code}
                          </span>
                        </td>
                        <td className="py-3 text-right">
                          <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/15 dark:text-rose-300">
                            {formatPct(row.attendance_pct)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {/* Recent Class Sessions */}
        <section className="flex flex-col rounded-2xl border border-border bg-surface-1 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-border p-5">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-foreground">
                Recent Class Sessions
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Latest sessions with attendance breakdown
              </p>
            </div>
            <Link
              href="/sessions"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="flex-1 p-5">
            {loading && !data ? (
              <div className="space-y-3">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-16 animate-pulse rounded-xl bg-surface-2" />
                ))}
              </div>
            ) : (data?.recentSessions?.length ?? 0) === 0 ? (
              <EmptyState
                icon={CalendarClock}
                title="No class sessions yet"
                description="Start by taking attendance for a course to create your first session."
                action={
                  <Link
                    href="/attendance"
                    className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3.5 text-xs font-medium text-primary-foreground hover:bg-primary-hover"
                  >
                    Take Attendance
                  </Link>
                }
              />
            ) : (
              <div className="space-y-2.5">
                {data!.recentSessions.map((session) => (
                  <Link
                    key={session.session_id}
                    href={`/attendance?course_id=${session.course_id}&date=${session.session_date.slice(0, 10)}`}
                    className="group flex flex-col gap-2.5 rounded-xl border border-border bg-surface-2/40 p-3.5 transition-colors hover:border-border-strong hover:bg-surface-2 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md border border-border bg-surface-1 px-2 py-0.5 font-mono text-xs font-medium text-foreground">
                          {session.course_code}
                        </span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {formatDate(session.session_date)}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-sm font-medium text-foreground group-hover:text-primary">
                        {session.topic || session.course_title}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5 font-mono text-[11px] tabular-nums">
                      <span
                        title="Present"
                        className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-300"
                      >
                        P {session.present_count}
                      </span>
                      <span
                        title="Late"
                        className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-medium text-amber-800 dark:border-amber-500/25 dark:bg-amber-500/15 dark:text-amber-300"
                      >
                        L {session.late_count}
                      </span>
                      <span
                        title="Absent"
                        className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 font-medium text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/15 dark:text-rose-300"
                      >
                        A {session.absent_count}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  tone = "neutral",
  href,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  tone?: "neutral" | "positive" | "danger";
  href?: string;
}) {
  const inner = (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-border bg-surface-1 p-5 transition-colors hover:border-border-strong">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <span
          className={
            tone === "danger"
              ? "flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400"
              : tone === "positive"
                ? "flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400"
                : "flex h-8 w-8 items-center justify-center rounded-lg bg-surface-2 text-muted-foreground"
          }
        >
          <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </span>
      </div>
      <div className="mt-3">
        <p
          className={`text-3xl font-semibold tracking-tight tabular-nums ${
            tone === "danger"
              ? "text-rose-600 dark:text-rose-400"
              : "text-foreground"
          }`}
        >
          {value}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">{sub}</p>
      </div>
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-2xl">
        {inner}
      </Link>
    );
  }
  return inner;
}
