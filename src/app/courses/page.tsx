"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Plus,
  BookOpen,
  Users,
  Pencil,
  Trash2,
  UserPlus,
  UserMinus,
} from "lucide-react";
import { PageHeader, EmptyState, ErrorBanner, TableSkeleton } from "@/components/page-primitives";
import { ConfirmDeleteModal, Modal } from "@/components/modal";
import { useApp } from "@/components/providers";
import type { Course } from "@/lib/types";
import { formatDate } from "@/lib/utils";

interface CourseFormState {
  course_code: string;
  course_title: string;
  credit_hours: string;
}

const INITIAL_COURSE_FORM: CourseFormState = {
  course_code: "",
  course_title: "",
  credit_hours: "3",
};

interface EnrollmentStudent {
  student_id: number;
  roll_no: string;
  full_name: string;
  email: string | null;
  semester: number;
  enrolled_on?: string;
}

export default function CoursesPage() {
  const { toast } = useApp();
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [form, setForm] = useState<CourseFormState>(INITIAL_COURSE_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [deletingCourse, setDeletingCourse] = useState<Course | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Enrollment manager modal
  const [enrollmentCourse, setEnrollmentCourse] = useState<Course | null>(null);
  const [enrolledStudents, setEnrolledStudents] = useState<EnrollmentStudent[]>([]);
  const [availableStudents, setAvailableStudents] = useState<EnrollmentStudent[]>([]);
  const [selectedAvailableIds, setSelectedAvailableIds] = useState<number[]>([]);
  const [selectedEnrolledIds, setSelectedEnrolledIds] = useState<number[]>([]);
  const [loadingEnrollments, setLoadingEnrollments] = useState(false);
  const [savingEnrollments, setSavingEnrollments] = useState(false);

  const fetchCourses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/courses", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load courses.");
      setCourses(json.courses ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load courses.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchCourses();
  }, [fetchCourses]);

  const openCreateModal = () => {
    setEditingCourse(null);
    setForm(INITIAL_COURSE_FORM);
    setFormError(null);
    setCourseModalOpen(true);
  };

  const openEditModal = (course: Course) => {
    setEditingCourse(course);
    setForm({
      course_code: course.course_code,
      course_title: course.course_title,
      credit_hours: String(course.credit_hours),
    });
    setFormError(null);
    setCourseModalOpen(true);
  };

  const handleSaveCourse = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const credits = Number(form.credit_hours);
    if (!form.course_code.trim()) {
      setFormError("Course code is required.");
      return;
    }
    if (!form.course_title.trim()) {
      setFormError("Course title is required.");
      return;
    }
    if (!Number.isInteger(credits) || credits <= 0) {
      setFormError("Credit hours must be a positive whole number greater than 0.");
      return;
    }

    setSubmitting(true);
    try {
      const url = editingCourse ? `/api/courses/${editingCourse.course_id}` : "/api/courses";
      const method = editingCourse ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          course_code: form.course_code.trim().toUpperCase(),
          course_title: form.course_title.trim(),
          credit_hours: credits,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFormError(json.error || "Failed to save course.");
        return;
      }

      toast({
        type: "success",
        title: editingCourse ? "Course updated" : "Course created",
        description: `${form.course_code.trim().toUpperCase()} — ${form.course_title.trim()}`,
      });
      setCourseModalOpen(false);
      await fetchCourses();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save course.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteCourse = async () => {
    if (!deletingCourse) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/courses/${deletingCourse.course_id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to delete course.");
      toast({
        type: "success",
        title: "Course deleted",
        description: `${deletingCourse.course_code} and all cascaded records removed.`,
      });
      setDeletingCourse(null);
      await fetchCourses();
    } catch (err) {
      toast({
        type: "error",
        title: "Delete failed",
        description: err instanceof Error ? err.message : "Failed to delete course.",
      });
    } finally {
      setDeleting(false);
    }
  };

  const openEnrollmentManager = async (course: Course) => {
    setEnrollmentCourse(course);
    setSelectedAvailableIds([]);
    setSelectedEnrolledIds([]);
    setLoadingEnrollments(true);
    try {
      const res = await fetch(`/api/courses/${course.course_id}/enrollments`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load enrollments.");
      setEnrolledStudents(json.enrolled ?? []);
      setAvailableStudents(json.available ?? []);
    } catch (err) {
      toast({
        type: "error",
        title: "Enrollment load failed",
        description: err instanceof Error ? err.message : "Unable to load enrollments.",
      });
    } finally {
      setLoadingEnrollments(false);
    }
  };

  const refreshEnrollments = async (courseId: number) => {
    const res = await fetch(`/api/courses/${courseId}/enrollments`, { cache: "no-store" });
    const json = await res.json();
    if (res.ok) {
      setEnrolledStudents(json.enrolled ?? []);
      setAvailableStudents(json.available ?? []);
    }
    await fetchCourses();
  };

  const handleBulkEnroll = async () => {
    if (!enrollmentCourse || selectedAvailableIds.length === 0) return;
    setSavingEnrollments(true);
    try {
      const res = await fetch(`/api/courses/${enrollmentCourse.course_id}/enrollments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ student_ids: selectedAvailableIds }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to enroll students.");
      toast({
        type: "success",
        title: "Students enrolled",
        description: `Enrolled ${json.enrolledCount} student(s) in ${enrollmentCourse.course_code}.`,
      });
      setSelectedAvailableIds([]);
      await refreshEnrollments(enrollmentCourse.course_id);
    } catch (err) {
      toast({
        type: "error",
        title: "Enrollment failed",
        description: err instanceof Error ? err.message : "Failed to enroll students.",
      });
    } finally {
      setSavingEnrollments(false);
    }
  };

  const handleBulkUnenroll = async () => {
    if (!enrollmentCourse || selectedEnrolledIds.length === 0) return;
    setSavingEnrollments(true);
    try {
      const res = await fetch(`/api/courses/${enrollmentCourse.course_id}/enrollments`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ student_ids: selectedEnrolledIds }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to unenroll students.");
      toast({
        type: "success",
        title: "Students unenrolled",
        description: `Removed ${json.unenrolledCount} student(s) from ${enrollmentCourse.course_code}.`,
      });
      setSelectedEnrolledIds([]);
      await refreshEnrollments(enrollmentCourse.course_id);
    } catch (err) {
      toast({
        type: "error",
        title: "Unenrollment failed",
        description: err instanceof Error ? err.message : "Failed to unenroll students.",
      });
    } finally {
      setSavingEnrollments(false);
    }
  };

  const toggleId = (list: number[], id: number, setter: (v: number[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Catalog // public.courses & enrollments"
        title="Courses & Enrollments"
        description="Manage courses, credit hours, and bulk student enrollments without duplicating (student_id, course_id)."
        actions={
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary-hover cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Course
          </button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => void fetchCourses()} />}

      {loading ? (
        <TableSkeleton rows={5} cols={4} />
      ) : courses.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No courses in the catalog"
          description="Create your first course to begin enrolling students and logging class sessions."
          action={
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3.5 text-xs font-medium text-primary-foreground hover:bg-primary-hover cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add First Course
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {courses.map((course) => (
            <article
              key={course.course_id}
              className="flex flex-col justify-between rounded-2xl border border-border bg-surface-1 p-5 transition-colors hover:border-border-strong"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <span className="rounded-md border border-border bg-surface-2 px-2.5 py-1 font-mono text-xs font-semibold text-foreground">
                    {course.course_code}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(course)}
                      aria-label={`Edit ${course.course_code}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingCourse(course)}
                      aria-label={`Delete ${course.course_code}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <h2 className="mt-3 text-base font-semibold tracking-tight text-foreground">
                  {course.course_title}
                </h2>
                <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                  {course.credit_hours} Credit Hour{course.credit_hours === 1 ? "" : "s"}
                </p>
              </div>

              <div className="mt-5 space-y-3 border-t border-border pt-4">
                <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                  <span>{course.enrolled_count ?? 0} enrolled student(s)</span>
                  <span>{course.sessions_count ?? 0} session(s)</span>
                </div>
                <button
                  type="button"
                  onClick={() => void openEnrollmentManager(course)}
                  className="flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-border bg-surface-2 text-xs font-medium text-foreground transition-colors hover:border-border-strong hover:bg-accent hover:text-accent-foreground cursor-pointer"
                >
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  Manage Enrollments
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Course Create / Edit Modal */}
      <Modal
        open={courseModalOpen}
        onClose={() => setCourseModalOpen(false)}
        title={editingCourse ? "Edit Course" : "Add New Course"}
        description="Course code must be unique and credit hours must be greater than 0."
      >
        <form onSubmit={handleSaveCourse} noValidate className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="course-code" className="mb-1.5 block text-xs font-medium text-foreground">
                Course Code <span className="text-rose-500">*</span>
              </label>
              <input
                id="course-code"
                type="text"
                maxLength={20}
                value={form.course_code}
                onChange={(e) => setForm((p) => ({ ...p, course_code: e.target.value }))}
                placeholder="e.g. CS301"
                className="h-10 w-full rounded-lg border border-input bg-background px-3 font-mono text-sm uppercase text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <div>
              <label htmlFor="course-credits" className="mb-1.5 block text-xs font-medium text-foreground">
                Credit Hours <span className="text-rose-500">*</span>
              </label>
              <input
                id="course-credits"
                type="number"
                min={1}
                step={1}
                value={form.credit_hours}
                onChange={(e) => setForm((p) => ({ ...p, credit_hours: e.target.value }))}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 font-mono text-sm tabular-nums text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
          </div>

          <div>
            <label htmlFor="course-title" className="mb-1.5 block text-xs font-medium text-foreground">
              Course Title <span className="text-rose-500">*</span>
            </label>
            <input
              id="course-title"
              type="text"
              maxLength={120}
              value={form.course_title}
              onChange={(e) => setForm((p) => ({ ...p, course_title: e.target.value }))}
              placeholder="e.g. Database Systems"
              className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3">
            <button
              type="button"
              onClick={() => setCourseModalOpen(false)}
              className="h-10 rounded-lg border border-border bg-surface-1 px-4 text-sm font-medium text-foreground hover:bg-surface-2 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-10 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
            >
              {submitting ? "Saving..." : editingCourse ? "Save Changes" : "Create Course"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Bulk Enrollment Manager Modal */}
      <Modal
        open={Boolean(enrollmentCourse)}
        onClose={() => setEnrollmentCourse(null)}
        title={
          enrollmentCourse
            ? `Enrollments — ${enrollmentCourse.course_code}`
            : "Manage Enrollments"
        }
        description={
          enrollmentCourse
            ? `Enroll or unenroll students in ${enrollmentCourse.course_title}. Duplicates are prevented via the composite primary key (student_id, course_id).`
            : undefined
        }
        maxWidthClass="max-w-3xl"
      >
        {loadingEnrollments ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            Loading course enrollments...
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Available Students */}
            <div className="flex flex-col rounded-xl border border-border bg-surface-2/40 p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Available ({availableStudents.length})
                </h3>
                {availableStudents.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedAvailableIds(
                        selectedAvailableIds.length === availableStudents.length
                          ? []
                          : availableStudents.map((s) => s.student_id)
                      )
                    }
                    className="text-xs font-medium text-primary hover:underline cursor-pointer"
                  >
                    {selectedAvailableIds.length === availableStudents.length
                      ? "Clear"
                      : "Select all"}
                  </button>
                )}
              </div>
              <div className="max-h-64 flex-1 space-y-1.5 overflow-y-auto pr-1">
                {availableStudents.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    All students are already enrolled in this course.
                  </p>
                ) : (
                  availableStudents.map((student) => (
                    <label
                      key={student.student_id}
                      className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-surface-1 px-3 py-2 text-xs transition-colors hover:bg-surface-2"
                    >
                      <input
                        type="checkbox"
                        checked={selectedAvailableIds.includes(student.student_id)}
                        onChange={() =>
                          toggleId(
                            selectedAvailableIds,
                            student.student_id,
                            setSelectedAvailableIds
                          )
                        }
                        className="h-4 w-4 rounded border-input accent-teal-600"
                      />
                      <span className="font-mono font-medium text-foreground">
                        {student.roll_no}
                      </span>
                      <span className="truncate text-foreground">{student.full_name}</span>
                      <span className="ml-auto text-muted-foreground">S{student.semester}</span>
                    </label>
                  ))
                )}
              </div>
              <button
                type="button"
                disabled={savingEnrollments || selectedAvailableIds.length === 0}
                onClick={handleBulkEnroll}
                className="mt-3 inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                Enroll Selected ({selectedAvailableIds.length})
              </button>
            </div>

            {/* Enrolled Students */}
            <div className="flex flex-col rounded-xl border border-border bg-surface-2/40 p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Enrolled ({enrolledStudents.length})
                </h3>
                {enrolledStudents.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedEnrolledIds(
                        selectedEnrolledIds.length === enrolledStudents.length
                          ? []
                          : enrolledStudents.map((s) => s.student_id)
                      )
                    }
                    className="text-xs font-medium text-primary hover:underline cursor-pointer"
                  >
                    {selectedEnrolledIds.length === enrolledStudents.length
                      ? "Clear"
                      : "Select all"}
                  </button>
                )}
              </div>
              <div className="max-h-64 flex-1 space-y-1.5 overflow-y-auto pr-1">
                {enrolledStudents.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    No students enrolled yet.
                  </p>
                ) : (
                  enrolledStudents.map((student) => (
                    <label
                      key={student.student_id}
                      className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-surface-1 px-3 py-2 text-xs transition-colors hover:bg-surface-2"
                    >
                      <input
                        type="checkbox"
                        checked={selectedEnrolledIds.includes(student.student_id)}
                        onChange={() =>
                          toggleId(
                            selectedEnrolledIds,
                            student.student_id,
                            setSelectedEnrolledIds
                          )
                        }
                        className="h-4 w-4 rounded border-input accent-rose-600"
                      />
                      <span className="font-mono font-medium text-foreground">
                        {student.roll_no}
                      </span>
                      <span className="truncate text-foreground">{student.full_name}</span>
                      <span className="ml-auto text-[10px] text-muted-foreground tabular-nums">
                        {student.enrolled_on ? formatDate(student.enrolled_on) : ""}
                      </span>
                    </label>
                  ))
                )}
              </div>
              <button
                type="button"
                disabled={savingEnrollments || selectedEnrolledIds.length === 0}
                onClick={handleBulkUnenroll}
                className="mt-3 inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25 cursor-pointer"
              >
                <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                Unenroll Selected ({selectedEnrolledIds.length})
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDeleteModal
        open={Boolean(deletingCourse)}
        onClose={() => setDeletingCourse(null)}
        onConfirm={handleDeleteCourse}
        loading={deleting}
        title="Delete Course"
        itemName={
          deletingCourse
            ? `${deletingCourse.course_code} (${deletingCourse.course_title})`
            : ""
        }
        cascadeWarning="Deleting this course will automatically cascade-delete all enrollments, class sessions, and attendance records linked to this course."
      />
    </div>
  );
}
