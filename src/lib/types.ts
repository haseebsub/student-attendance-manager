export type AttendanceStatus = "Present" | "Absent" | "Late";

export interface Student {
  student_id: number;
  roll_no: string;
  full_name: string;
  email: string | null;
  semester: number;
  created_at: string;
  enrolled_courses_count?: number;
  attendance_pct?: number | null;
}

export interface Course {
  course_id: number;
  course_code: string;
  course_title: string;
  credit_hours: number;
  enrolled_count?: number;
  sessions_count?: number;
}

export interface ClassSession {
  session_id: number;
  course_id: number;
  course_code: string;
  course_title: string;
  session_date: string;
  topic: string | null;
  present_count: number;
  late_count: number;
  absent_count: number;
  total_marked: number;
}

export interface LowAttendanceRow {
  roll_no: string;
  full_name: string;
  course_code: string;
  attendance_pct: number;
}

export interface DashboardData {
  kpis: {
    totalStudents: number;
    totalCourses: number;
    totalSessions: number;
    overallAttendanceRate: number | null;
    lowAttendanceCount: number;
  };
  lowAttendance: LowAttendanceRow[];
  courses: { course_id: number; course_code: string; course_title: string }[];
  recentSessions: ClassSession[];
}

export interface RosterStudent {
  student_id: number;
  roll_no: string;
  full_name: string;
  email: string | null;
  semester: number;
  status: AttendanceStatus | null;
  remarks: string | null;
  marked_at: string | null;
}

export interface StudentDetail {
  student: Student;
  courses: {
    course_id: number;
    course_code: string;
    course_title: string;
    credit_hours: number;
    enrolled_on: string;
    present_count: number;
    late_count: number;
    absent_count: number;
    total_marked: number;
    attendance_pct: number | null;
  }[];
  history: {
    attendance_id: number;
    session_id: number;
    session_date: string;
    topic: string | null;
    course_code: string;
    course_title: string;
    status: AttendanceStatus;
    remarks: string | null;
    marked_at: string;
  }[];
}

export interface ReportRow {
  student_id: number;
  roll_no: string;
  full_name: string;
  semester: number;
  course_id: number;
  course_code: string;
  course_title: string;
  present_count: number;
  late_count: number;
  absent_count: number;
  total_marked: number;
  attendance_pct: number | null;
}
