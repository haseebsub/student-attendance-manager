"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Eye,
  Users,
} from "lucide-react";
import { PageHeader, EmptyState, ErrorBanner, TableSkeleton } from "@/components/page-primitives";
import { ConfirmDeleteModal, Modal } from "@/components/modal";
import { RiskBadge } from "@/components/status-pill";
import { useApp } from "@/components/providers";
import type { Student } from "@/lib/types";
import { formatPct } from "@/lib/utils";

interface FormState {
  roll_no: string;
  full_name: string;
  email: string;
  semester: string;
}

const INITIAL_FORM: FormState = {
  roll_no: "",
  full_name: "",
  email: "",
  semester: "1",
};

export default function StudentsPage() {
  const { toast } = useApp();
  const [students, setStudents] = useState<Student[]>([]);
  const [search, setSearch] = useState("");
  const [semesterFilter, setSemesterFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const [deletingStudent, setDeletingStudent] = useState<Student | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchStudents = useCallback(async (q: string, sem: string) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("search", q.trim());
      if (sem) params.set("semester", sem);
      const qs = params.toString() ? `?${params.toString()}` : "";
      const res = await fetch(`/api/students${qs}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load students.");
      setStudents(json.students ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load students.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchStudents(search, semesterFilter);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [search, semesterFilter, fetchStudents]);

  const openCreateModal = () => {
    setEditingStudent(null);
    setForm(INITIAL_FORM);
    setFormError(null);
    setFieldErrors({});
    setModalOpen(true);
  };

  const openEditModal = (student: Student) => {
    setEditingStudent(student);
    setForm({
      roll_no: student.roll_no,
      full_name: student.full_name,
      email: student.email ?? "",
      semester: String(student.semester),
    });
    setFormError(null);
    setFieldErrors({});
    setModalOpen(true);
  };

  const validateClient = (): boolean => {
    const errs: Record<string, string> = {};
    if (!form.roll_no.trim()) errs.roll_no = "Roll number is required.";
    else if (form.roll_no.trim().length > 30) errs.roll_no = "Max 30 characters.";

    if (!form.full_name.trim()) errs.full_name = "Full name is required.";
    else if (form.full_name.trim().length > 120) errs.full_name = "Max 120 characters.";

    if (form.email.trim()) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
        errs.email = "Enter a valid email address.";
      }
    }

    const sem = Number(form.semester);
    if (!Number.isInteger(sem) || sem < 1 || sem > 8) {
      errs.semester = "Semester must be an integer between 1 and 8.";
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!validateClient()) return;

    setSubmitting(true);
    try {
      const payload = {
        roll_no: form.roll_no.trim(),
        full_name: form.full_name.trim(),
        email: form.email.trim() || null,
        semester: Number(form.semester),
      };

      const url = editingStudent
        ? `/api/students/${editingStudent.student_id}`
        : "/api/students";
      const method = editingStudent ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.field) {
          setFieldErrors({ [json.field]: json.error });
        }
        setFormError(json.error || "Failed to save student.");
        return;
      }

      toast({
        type: "success",
        title: editingStudent ? "Student updated" : "Student added",
        description: `${payload.roll_no} — ${payload.full_name}`,
      });
      setModalOpen(false);
      await fetchStudents(search, semesterFilter);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save student.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingStudent) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/students/${deletingStudent.student_id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to delete student.");

      toast({
        type: "success",
        title: "Student deleted",
        description: `${deletingStudent.roll_no} and related records removed.`,
      });
      setDeletingStudent(null);
      await fetchStudents(search, semesterFilter);
    } catch (err) {
      toast({
        type: "error",
        title: "Delete failed",
        description: err instanceof Error ? err.message : "Failed to delete student.",
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Directory // public.students"
        title="Students Management"
        description="Search, add, update, and inspect individual student enrollment and attendance histories."
        actions={
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary-hover active:scale-[0.98] cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Student
          </button>
        }
      />

      {/* Search & Filter Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface-1 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <label htmlFor="student-search" className="sr-only">
            Search students by roll number, name, or email
          </label>
          <input
            id="student-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by roll no, full name, or email..."
            className="h-10 w-full rounded-lg border border-input bg-surface-2 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="semester-filter" className="text-xs font-medium text-muted-foreground whitespace-nowrap">
            Semester
          </label>
          <select
            id="semester-filter"
            value={semesterFilter}
            onChange={(e) => setSemesterFilter(e.target.value)}
            className="h-10 rounded-lg border border-input bg-surface-2 px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">All (1–8)</option>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
              <option key={sem} value={String(sem)}>
                Semester {sem}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void fetchStudents(search, semesterFilter)} />}

      {loading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : students.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No matching students found"
          description={
            search || semesterFilter
              ? "Try adjusting your search query or semester filter."
              : "Add your first student to start managing enrollments and attendance."
          }
          action={
            !search && !semesterFilter ? (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3.5 text-xs font-medium text-primary-foreground hover:bg-primary-hover cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add First Student
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-surface-1">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-2/60 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-5 py-3">Roll No</th>
                  <th className="px-5 py-3">Full Name</th>
                  <th className="px-5 py-3">Email</th>
                  <th className="px-5 py-3">Semester</th>
                  <th className="px-5 py-3">Courses</th>
                  <th className="px-5 py-3">Attendance</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {students.map((student) => (
                  <tr key={student.student_id} className="transition-colors hover:bg-surface-2/40">
                    <td className="px-5 py-3.5 font-mono text-xs font-medium text-foreground whitespace-nowrap">
                      {student.roll_no}
                    </td>
                    <td className="px-5 py-3.5 font-medium text-foreground whitespace-nowrap">
                      <Link
                        href={`/students/${student.student_id}`}
                        className="hover:text-primary hover:underline"
                      >
                        {student.full_name}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5 text-muted-foreground">
                      {student.email || "—"}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs tabular-nums text-foreground">
                      Sem {student.semester}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs tabular-nums text-muted-foreground">
                      {student.enrolled_courses_count ?? 0}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs tabular-nums text-foreground">
                          {formatPct(student.attendance_pct)}
                        </span>
                        <RiskBadge percentage={student.attendance_pct} />
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          href={`/students/${student.student_id}`}
                          aria-label={`View ${student.full_name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground"
                        >
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => openEditModal(student)}
                          aria-label={`Edit ${student.full_name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground cursor-pointer"
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingStudent(student)}
                          aria-label={`Delete ${student.full_name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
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

      {/* Add / Edit Student Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingStudent ? "Edit Student" : "Add New Student"}
        description="Roll number and email must be unique. Semester must be between 1 and 8."
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
            >
              {formError}
            </div>
          )}

          <div>
            <label htmlFor="student-roll" className="mb-1.5 block text-xs font-medium text-foreground">
              Roll Number <span className="text-rose-500">*</span>
            </label>
            <input
              id="student-roll"
              type="text"
              maxLength={30}
              value={form.roll_no}
              onChange={(e) => {
                setForm((p) => ({ ...p, roll_no: e.target.value }));
                setFieldErrors((p) => ({ ...p, roll_no: "" }));
              }}
              placeholder="e.g. CS-2024-001"
              className="h-10 w-full rounded-lg border border-input bg-background px-3 font-mono text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            {fieldErrors.roll_no && (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{fieldErrors.roll_no}</p>
            )}
          </div>

          <div>
            <label htmlFor="student-name" className="mb-1.5 block text-xs font-medium text-foreground">
              Full Name <span className="text-rose-500">*</span>
            </label>
            <input
              id="student-name"
              type="text"
              maxLength={120}
              value={form.full_name}
              onChange={(e) => {
                setForm((p) => ({ ...p, full_name: e.target.value }));
                setFieldErrors((p) => ({ ...p, full_name: "" }));
              }}
              placeholder="e.g. Ayesha Khan"
              className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            {fieldErrors.full_name && (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{fieldErrors.full_name}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="student-email" className="mb-1.5 block text-xs font-medium text-foreground">
                Email (Optional)
              </label>
              <input
                id="student-email"
                type="email"
                maxLength={150}
                value={form.email}
                onChange={(e) => {
                  setForm((p) => ({ ...p, email: e.target.value }));
                  setFieldErrors((p) => ({ ...p, email: "" }));
                }}
                placeholder="ayesha@university.edu"
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              {fieldErrors.email && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{fieldErrors.email}</p>
              )}
            </div>

            <div>
              <label htmlFor="student-semester" className="mb-1.5 block text-xs font-medium text-foreground">
                Semester (1–8) <span className="text-rose-500">*</span>
              </label>
              <select
                id="student-semester"
                value={form.semester}
                onChange={(e) => {
                  setForm((p) => ({ ...p, semester: e.target.value }));
                  setFieldErrors((p) => ({ ...p, semester: "" }));
                }}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                  <option key={sem} value={String(sem)}>
                    {sem}
                  </option>
                ))}
              </select>
              {fieldErrors.semester && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.semester}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="h-10 rounded-lg border border-border bg-surface-1 px-4 text-sm font-medium text-foreground hover:bg-surface-2 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-10 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
            >
              {submitting ? "Saving..." : editingStudent ? "Save Changes" : "Create Student"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDeleteModal
        open={Boolean(deletingStudent)}
        onClose={() => setDeletingStudent(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Student"
        itemName={
          deletingStudent ? `${deletingStudent.roll_no} (${deletingStudent.full_name})` : ""
        }
        cascadeWarning="Deleting this student will automatically cascade-delete all of their course enrollments and attendance records in the database."
      />
    </div>
  );
}
