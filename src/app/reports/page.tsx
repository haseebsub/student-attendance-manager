"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Download, FileBarChart2, FilterX } from "lucide-react";
import { PageHeader, EmptyState, ErrorBanner, TableSkeleton } from "@/components/page-primitives";
import { RiskBadge } from "@/components/status-pill";
import type { Course, ReportRow } from "@/lib/types";
import { formatPct } from "@/lib/utils";

export default function ReportsPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [courseFilter, setCourseFilter] = useState("");
  const [semesterFilter, setSemesterFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/courses", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setCourses(j.courses ?? []))
      .catch(() => {});
  }, []);

  const buildQueryString = useCallback(
    (extra?: Record<string, string>) => {
      const params = new URLSearchParams();
      if (courseFilter) params.set("course_id", courseFilter);
      if (semesterFilter) params.set("semester", semesterFilter);
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);
      if (extra) {
        for (const [k, v] of Object.entries(extra)) params.set(k, v);
      }
      return params.toString() ? `?${params.toString()}` : "";
    },
    [courseFilter, semesterFilter, fromDate, toDate]
  );

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/reports${buildQueryString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to generate report.");
      setRows(json.rows ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate report.");
    } finally {
      setLoading(false);
    }
  }, [buildQueryString]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const csvUrl = `/api/reports${buildQueryString({ format: "csv" })}`;
  const hasFilters = Boolean(courseFilter || semesterFilter || fromDate || toDate);

  const atRiskCount = rows.filter(
    (r) => r.attendance_pct !== null && r.attendance_pct < 75
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Analytics // Filterable Export"
        title="Attendance Reports"
        description="Analyze Present, Late, and Absent totals across courses, semesters, and custom date ranges, then export cleanly to CSV."
        actions={
          <a
            href={csvUrl}
            download="attendance-report.csv"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary-hover"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Export to CSV
          </a>
        }
      />

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-border bg-surface-1 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label htmlFor="report-course" className="mb-1 block text-xs font-medium text-muted-foreground">
            Course
          </label>
          <select
            id="report-course"
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            className="h-10 w-full rounded-lg border border-input bg-surface-2 px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">All Courses</option>
            {courses.map((c) => (
              <option key={c.course_id} value={String(c.course_id)}>
                {c.course_code} — {c.course_title}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="report-semester" className="mb-1 block text-xs font-medium text-muted-foreground">
            Semester
          </label>
          <select
            id="report-semester"
            value={semesterFilter}
            onChange={(e) => setSemesterFilter(e.target.value)}
            className="h-10 w-full rounded-lg border border-input bg-surface-2 px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">All (1–8)</option>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
              <option key={sem} value={String(sem)}>
                Semester {sem}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="report-from" className="mb-1 block text-xs font-medium text-muted-foreground">
            From Date
          </label>
          <input
            id="report-from"
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="h-10 w-full rounded-lg border border-input bg-surface-2 px-3 text-sm tabular-nums text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <div>
          <label htmlFor="report-to" className="mb-1 block text-xs font-medium text-muted-foreground">
            To Date
          </label>
          <input
            id="report-to"
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="h-10 w-full rounded-lg border border-input bg-surface-2 px-3 text-sm tabular-nums text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <div className="flex items-end">
          <button
            type="button"
            disabled={!hasFilters}
            onClick={() => {
              setCourseFilter("");
              setSemesterFilter("");
              setFromDate("");
              setToDate("");
            }}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-border bg-surface-2 px-3 text-xs font-medium text-foreground transition-colors hover:bg-surface-1 disabled:opacity-40 cursor-pointer"
          >
            <FilterX className="h-3.5 w-3.5" aria-hidden="true" />
            Reset
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      {!loading && rows.length > 0 && (
        <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground tabular-nums">
          <span>
            Showing <strong className="text-foreground">{rows.length}</strong> enrollment row(s)
          </span>
          <span>
            At Risk (&lt;75%):{" "}
            <strong
              className={
                atRiskCount > 0 ? "text-rose-600 dark:text-rose-400" : "text-foreground"
              }
            >
              {atRiskCount}
            </strong>
          </span>
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={() => void loadReport()} />}

      {loading ? (
        <TableSkeleton rows={6} cols={7} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={FileBarChart2}
          title="No report data found"
          description="Enroll students in courses and record attendance sessions to generate summary reports."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-surface-1">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-2/60 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-5 py-3">Roll No</th>
                  <th className="px-5 py-3">Student</th>
                  <th className="px-5 py-3">Course</th>
                  <th className="px-5 py-3 text-right">Present</th>
                  <th className="px-5 py-3 text-right">Late</th>
                  <th className="px-5 py-3 text-right">Absent</th>
                  <th className="px-5 py-3 text-right">Rate</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((row) => (
                  <tr
                    key={`${row.student_id}-${row.course_id}`}
                    className="hover:bg-surface-2/40"
                  >
                    <td className="px-5 py-3.5 font-mono text-xs font-medium text-foreground whitespace-nowrap">
                      {row.roll_no}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <Link
                        href={`/students/${row.student_id}`}
                        className="font-medium text-foreground hover:text-primary hover:underline"
                      >
                        {row.full_name}
                      </Link>
                      <span className="ml-2 text-xs text-muted-foreground">
                        Sem {row.semester}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="rounded-md border border-border bg-surface-2 px-2 py-0.5 font-mono text-xs font-medium text-foreground">
                        {row.course_code}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-emerald-700 dark:text-emerald-400">
                      {row.present_count}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-amber-700 dark:text-amber-400">
                      {row.late_count}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-rose-700 dark:text-rose-400">
                      {row.absent_count}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs font-semibold tabular-nums text-foreground">
                      {formatPct(row.attendance_pct)}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <RiskBadge percentage={row.attendance_pct} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
