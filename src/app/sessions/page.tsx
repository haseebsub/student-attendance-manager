"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CalendarClock, ClipboardCheck, Pencil, Trash2, FilterX } from "lucide-react";
import { PageHeader, EmptyState, ErrorBanner, TableSkeleton } from "@/components/page-primitives";
import { ConfirmDeleteModal, Modal } from "@/components/modal";
import { useApp } from "@/components/providers";
import type { ClassSession, Course } from "@/lib/types";
import { formatDate } from "@/lib/utils";

export default function SessionsPage() {
  const { toast } = useApp();
  const [courses, setCourses] = useState<Course[]>([]);
  const [sessions, setSessions] = useState<ClassSession[]>([]);
  const [courseFilter, setCourseFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editingSession, setEditingSession] = useState<ClassSession | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editTopic, setEditTopic] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deletingSession, setDeletingSession] = useState<ClassSession | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    fetch("/api/courses", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setCourses(j.courses ?? []))
      .catch(() => {});
  }, []);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (courseFilter) params.set("course_id", courseFilter);
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);
      const qs = params.toString() ? `?${params.toString()}` : "";
      const res = await fetch(`/api/sessions${qs}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load class sessions.");
      setSessions(json.sessions ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load class sessions.");
    } finally {
      setLoading(false);
    }
  }, [courseFilter, fromDate, toDate]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const openEditModal = (session: ClassSession) => {
    setEditingSession(session);
    setEditDate(session.session_date.slice(0, 10));
    setEditTopic(session.topic ?? "");
    setEditError(null);
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingSession) return;
    setEditError(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/sessions/${editingSession.session_id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_date: editDate,
          topic: editTopic.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setEditError(json.error || "Failed to update session.");
        return;
      }
      toast({
        type: "success",
        title: "Session updated",
        description: `${editingSession.course_code} on ${editDate}`,
      });
      setEditingSession(null);
      await loadSessions();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Failed to update session.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingSession) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/sessions/${deletingSession.session_id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to delete session.");
      toast({
        type: "success",
        title: "Session deleted",
        description: `Removed ${deletingSession.course_code} session on ${formatDate(deletingSession.session_date)}.`,
      });
      setDeletingSession(null);
      await loadSessions();
    } catch (err) {
      toast({
        type: "error",
        title: "Delete failed",
        description: err instanceof Error ? err.message : "Failed to delete session.",
      });
    } finally {
      setDeleting(false);
    }
  };

  const hasFilters = Boolean(courseFilter || fromDate || toDate);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Schedule // public.class_sessions"
        title="Class Sessions"
        description="Browse, filter, edit, or delete conducted class sessions and jump straight into editing attendance."
        actions={
          <Link
            href="/attendance"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary-hover"
          >
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            New / Take Attendance
          </Link>
        }
      />

      {/* Filter Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-border bg-surface-1 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="session-course-filter" className="mb-1 block text-xs font-medium text-muted-foreground">
            Course
          </label>
          <select
            id="session-course-filter"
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
          <label htmlFor="session-from" className="mb-1 block text-xs font-medium text-muted-foreground">
            From Date
          </label>
          <input
            id="session-from"
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="h-10 w-full rounded-lg border border-input bg-surface-2 px-3 text-sm tabular-nums text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <div>
          <label htmlFor="session-to" className="mb-1 block text-xs font-medium text-muted-foreground">
            To Date
          </label>
          <input
            id="session-to"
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
              setFromDate("");
              setToDate("");
            }}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-border bg-surface-2 px-3 text-xs font-medium text-foreground transition-colors hover:bg-surface-1 disabled:opacity-40 cursor-pointer"
          >
            <FilterX className="h-3.5 w-3.5" aria-hidden="true" />
            Reset Filters
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void loadSessions()} />}

      {loading ? (
        <TableSkeleton rows={6} cols={5} />
      ) : sessions.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="No class sessions found"
          description={
            hasFilters
              ? "No sessions match the selected course or date range."
              : "Take attendance for a course to create your first class session."
          }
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
                  <th className="px-5 py-3">Summary</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sessions.map((session) => (
                  <tr key={session.session_id} className="hover:bg-surface-2/40">
                    <td className="px-5 py-3.5 text-xs font-medium tabular-nums text-foreground whitespace-nowrap">
                      {formatDate(session.session_date)}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="rounded-md border border-border bg-surface-2 px-2 py-0.5 font-mono text-xs font-medium text-foreground">
                        {session.course_code}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-foreground">
                      {session.topic || (
                        <span className="text-muted-foreground">{session.course_title}</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
                        <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-300">
                          P {session.present_count}
                        </span>
                        <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-800 dark:border-amber-500/25 dark:bg-amber-500/15 dark:text-amber-300">
                          L {session.late_count}
                        </span>
                        <span className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/15 dark:text-rose-300">
                          A {session.absent_count}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          href={`/attendance?course_id=${session.course_id}&date=${session.session_date.slice(0, 10)}`}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface-2 px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                        >
                          <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          Attendance
                        </Link>
                        <button
                          type="button"
                          onClick={() => openEditModal(session)}
                          aria-label={`Edit session ${session.session_id}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingSession(session)}
                          aria-label={`Delete session ${session.session_id}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Edit Session Modal */}
      <Modal
        open={Boolean(editingSession)}
        onClose={() => setEditingSession(null)}
        title={
          editingSession ? `Edit Session — ${editingSession.course_code}` : "Edit Session"
        }
        description="A course cannot have two sessions on the same date."
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          {editError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
            >
              {editError}
            </div>
          )}
          <div>
            <label htmlFor="edit-session-date" className="mb-1.5 block text-xs font-medium text-foreground">
              Session Date
            </label>
            <input
              id="edit-session-date"
              type="date"
              required
              value={editDate}
              onChange={(e) => setEditDate(e.target.value)}
              className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm tabular-nums text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          <div>
            <label htmlFor="edit-session-topic" className="mb-1.5 block text-xs font-medium text-foreground">
              Topic (Optional)
            </label>
            <input
              id="edit-session-topic"
              type="text"
              maxLength={200}
              value={editTopic}
              onChange={(e) => setEditTopic(e.target.value)}
              placeholder="e.g. ACID Transactions & Locking"
              className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setEditingSession(null)}
              className="h-10 rounded-lg border border-border bg-surface-1 px-4 text-sm font-medium text-foreground hover:bg-surface-2 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDeleteModal
        open={Boolean(deletingSession)}
        onClose={() => setDeletingSession(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Class Session"
        itemName={
          deletingSession
            ? `${deletingSession.course_code} on ${formatDate(deletingSession.session_date)}`
            : ""
        }
        cascadeWarning="Deleting this class session will automatically cascade-delete every student attendance record marked for this session."
      />
    </div>
  );
}
