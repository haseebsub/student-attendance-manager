"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  CheckCheck,
  Save,
  Users,
  Calendar,
  BookOpen,
  Info,
  ClipboardCheck,
} from "lucide-react";
import { PageHeader, EmptyState, ErrorBanner, TableSkeleton } from "@/components/page-primitives";
import { useApp } from "@/components/providers";
import type { AttendanceStatus, Course, RosterStudent } from "@/lib/types";
import { cn, todayISO } from "@/lib/utils";

interface RosterRowState extends RosterStudent {
  draftStatus: AttendanceStatus;
  draftRemarks: string;
}

function AttendanceWorkspace() {
  const searchParams = useSearchParams();
  const { toast } = useApp();

  const [courses, setCourses] = useState<Course[]>([]);
  const [courseId, setCourseId] = useState<string>(searchParams.get("course_id") ?? "");
  const [sessionDate, setSessionDate] = useState<string>(
    searchParams.get("date") ?? todayISO()
  );
  const [topic, setTopic] = useState<string>("");
  const [existingSessionId, setExistingSessionId] = useState<number | null>(null);

  const [rows, setRows] = useState<RosterRowState[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoadingCourses(true);
      try {
        const res = await fetch("/api/courses", { cache: "no-store" });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to load courses.");
        if (!active) return;
        const list: Course[] = json.courses ?? [];
        setCourses(list);
        if (!courseId && list.length > 0) {
          setCourseId(String(list[0].course_id));
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Failed to load courses.");
      } finally {
        if (active) setLoadingCourses(false);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadRoster = useCallback(async (cId: string, sDate: string) => {
    if (!cId || !sDate) return;
    setLoadingRoster(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/attendance?course_id=${encodeURIComponent(cId)}&session_date=${encodeURIComponent(sDate)}`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load enrolled students.");

      setExistingSessionId(json.session?.session_id ?? null);
      setTopic(json.session?.topic ?? "");
      const roster: RosterStudent[] = json.roster ?? [];
      setRows(
        roster.map((student) => ({
          ...student,
          draftStatus: student.status ?? "Present",
          draftRemarks: student.remarks ?? "",
        }))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load attendance roster.");
      setRows([]);
    } finally {
      setLoadingRoster(false);
    }
  }, []);

  useEffect(() => {
    if (courseId && sessionDate) {
      void loadRoster(courseId, sessionDate);
    }
  }, [courseId, sessionDate, loadRoster]);

  const setStudentStatus = (studentId: number, status: AttendanceStatus) => {
    setRows((prev) =>
      prev.map((row) => (row.student_id === studentId ? { ...row, draftStatus: status } : row))
    );
  };

  const setStudentRemarks = (studentId: number, remarks: string) => {
    setRows((prev) =>
      prev.map((row) => (row.student_id === studentId ? { ...row, draftRemarks: remarks } : row))
    );
  };

  const markAllPresent = () => {
    setRows((prev) => prev.map((row) => ({ ...row, draftStatus: "Present" })));
    toast({
      type: "info",
      title: "All students marked Present",
      description: "Click Save Attendance to persist changes to PostgreSQL.",
    });
  };

  const counts = useMemo(() => {
    let present = 0;
    let late = 0;
    let absent = 0;
    for (const r of rows) {
      if (r.draftStatus === "Present") present += 1;
      else if (r.draftStatus === "Late") late += 1;
      else absent += 1;
    }
    return { present, late, absent };
  }, [rows]);

  const handleSave = async () => {
    if (!courseId || !sessionDate || rows.length === 0) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          course_id: Number(courseId),
          session_date: sessionDate,
          topic: topic.trim() || null,
          records: rows.map((r) => ({
            student_id: r.student_id,
            status: r.draftStatus,
            remarks: r.draftRemarks.trim() || null,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save attendance.");

      setExistingSessionId(json.session.session_id);
      toast({
        type: "success",
        title: json.createdSession ? "Session created & attendance saved" : "Attendance updated",
        description: `Saved ${json.savedCount} student record(s) for ${sessionDate}.`,
      });
      await loadRoster(courseId, sessionDate);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save attendance.";
      setError(msg);
      toast({ type: "error", title: "Save failed", description: msg });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Daily Workflow // Bulk Upsert"
        title="Take / Edit Attendance"
        description="Select a course and date to load existing records or start a new session. Changes are saved safely via ON CONFLICT (session_id, student_id) DO UPDATE."
        actions={
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || rows.length === 0 || !courseId}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary-hover active:scale-[0.98] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            {saving ? "Saving..." : "Save Attendance"}
          </button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => void loadRoster(courseId, sessionDate)} />}

      {/* Session Selector Card */}
      <section className="rounded-2xl border border-border bg-surface-1 p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-5">
            <label
              htmlFor="attendance-course"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              Course
            </label>
            <select
              id="attendance-course"
              value={courseId}
              disabled={loadingCourses}
              onChange={(e) => setCourseId(e.target.value)}
              className="h-10 w-full rounded-lg border border-input bg-surface-2 px-3 text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {courses.length === 0 ? (
                <option value="">No courses available</option>
              ) : (
                courses.map((course) => (
                  <option key={course.course_id} value={String(course.course_id)}>
                    {course.course_code} — {course.course_title}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="md:col-span-3">
            <label
              htmlFor="attendance-date"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
            >
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              Session Date
            </label>
            <input
              id="attendance-date"
              type="date"
              value={sessionDate}
              onChange={(e) => setSessionDate(e.target.value)}
              className="h-10 w-full rounded-lg border border-input bg-surface-2 px-3 text-sm font-medium text-foreground tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <div className="md:col-span-4">
            <label
              htmlFor="attendance-topic"
              className="mb-1.5 block text-xs font-medium text-muted-foreground"
            >
              Lecture Topic (Optional)
            </label>
            <input
              id="attendance-topic"
              type="text"
              maxLength={200}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. Normalization & Indexing"
              className="h-10 w-full rounded-lg border border-input bg-surface-2 px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        </div>

        {/* Status Bar + Mark All Present */}
        {courseId && !loadingRoster && (
          <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium",
                  existingSessionId
                    ? "border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-500/25 dark:bg-teal-500/15 dark:text-teal-300"
                    : "border-border bg-surface-2 text-muted-foreground"
                )}
              >
                <Info className="h-3.5 w-3.5" aria-hidden="true" />
                {existingSessionId
                  ? `Editing existing session #${existingSessionId}`
                  : "New session — will be created on save"}
              </span>
              {rows.length > 0 && (
                <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
                  <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-300">
                    Present {counts.present}
                  </span>
                  <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-800 dark:border-amber-500/25 dark:bg-amber-500/15 dark:text-amber-300">
                    Late {counts.late}
                  </span>
                  <span className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/15 dark:text-rose-300">
                    Absent {counts.absent}
                  </span>
                </div>
              )}
            </div>

            {rows.length > 0 && (
              <button
                type="button"
                onClick={markAllPresent}
                className="inline-flex h-9 items-center gap-1.5 self-start rounded-lg border border-border bg-surface-1 px-3 text-xs font-medium text-foreground transition-colors hover:bg-surface-2 sm:self-auto cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                Mark All Present
              </button>
            )}
          </div>
        )}
      </section>

      {/* Roster Table */}
      {loadingCourses || loadingRoster ? (
        <TableSkeleton rows={6} cols={4} />
      ) : courses.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No courses created yet"
          description="Create a course and enroll students before taking attendance."
          action={
            <Link
              href="/courses"
              className="inline-flex h-9 items-center rounded-lg bg-primary px-3.5 text-xs font-medium text-primary-foreground hover:bg-primary-hover"
            >
              Go to Courses
            </Link>
          }
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No students enrolled in this course"
          description="Enroll students into this course via Courses & Enrollments to display them in the attendance roster."
          action={
            <Link
              href="/courses"
              className="inline-flex h-9 items-center rounded-lg bg-primary px-3.5 text-xs font-medium text-primary-foreground hover:bg-primary-hover"
            >
              Manage Enrollments
            </Link>
          }
        />
      ) : (
        <section className="overflow-hidden rounded-2xl border border-border bg-surface-1">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-2/60 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-5 py-3">Roll No</th>
                  <th className="px-5 py-3">Student</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Remarks (Optional)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((row) => (
                  <tr
                    key={row.student_id}
                    className="transition-colors hover:bg-surface-2/40"
                  >
                    <td className="px-5 py-3.5 font-mono text-xs font-medium text-foreground whitespace-nowrap">
                      {row.roll_no}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-foreground">{row.full_name}</div>
                      <div className="text-xs text-muted-foreground">
                        Semester {row.semester}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div
                        role="group"
                        aria-label={`Attendance status for ${row.full_name}`}
                        className="inline-flex rounded-lg border border-border bg-surface-2 p-1"
                      >
                        {(["Present", "Late", "Absent"] as AttendanceStatus[]).map((status) => {
                          const active = row.draftStatus === status;
                          return (
                            <button
                              key={status}
                              type="button"
                              onClick={() => setStudentStatus(row.student_id, status)}
                              aria-pressed={active}
                              className={cn(
                                "rounded-md px-3 py-1.5 text-xs font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer",
                                active && status === "Present" &&
                                  "bg-emerald-600 text-white shadow-sm dark:bg-emerald-500 dark:text-slate-950",
                                active && status === "Late" &&
                                  "bg-amber-500 text-slate-950 shadow-sm dark:bg-amber-400",
                                active && status === "Absent" &&
                                  "bg-rose-600 text-white shadow-sm dark:bg-rose-500 dark:text-white",
                                !active && "text-muted-foreground hover:text-foreground"
                              )}
                            >
                              {status}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 min-w-[200px]">
                      <input
                        type="text"
                        maxLength={255}
                        value={row.draftRemarks}
                        onChange={(e) => setStudentRemarks(row.student_id, e.target.value)}
                        placeholder="Add note..."
                        aria-label={`Remarks for ${row.full_name}`}
                        className="h-9 w-full rounded-lg border border-input bg-background px-3 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col gap-3 border-t border-border bg-surface-2/40 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <ClipboardCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              <span className="tabular-nums">
                {rows.length} enrolled student(s) ready to save
              </span>
            </div>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              {saving ? "Saving..." : "Save Attendance"}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

export default function AttendancePage() {
  return (
    <Suspense fallback={<TableSkeleton rows={6} cols={4} />}>
      <AttendanceWorkspace />
    </Suspense>
  );
}
