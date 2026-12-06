import { Document, Types } from "mongoose";

export interface IStudentSnapshot {
  studentId: string;
  studentName: string;
  classRoll: string;
  className: string;
}

export interface IExamSnapshot {
  examId: Types.ObjectId;
  name: string;
  examType: "semester" | "yearly" | "test" | "pre-test" | "model-test";
}

export interface IBehavioralData {
  attendance: { present: number; total: number; marks: number };
  meetings: { attended: number; total: number; marks: number };
  fees: { paid: number; total: number; marks: number };
  discipline: { obtained: number; total: number; marks: number };
  totalBehavioralMarks: number;
}

// ✅ UPDATED: Added breakdown for Written, MCQ, Practical
export interface ISubjectResult {
  subjectId: Types.ObjectId;
  name: string;
  nameBn: string;
  code: string;
  totalMarks: number; // মোট নম্বর (যেমন ১০০ বা ৫০)

  writtenMarks: number; // লিখিত নম্বর
  obtainedWritten: number; // লিখিত-এ প্রাপ্ত নম্বর

  mcqMarks?: number; // MCQ নম্বর (ঐচ্ছিক)
  obtainedMcq?: number; // MCQ-তে প্রাপ্ত নম্বর (ঐচ্ছিক)

  practicalMarks?: number; // ব্যবহারিক的最高 নম্বর (ঐচ্ছিক)
  obtainedPractical?: number; // ব্যবহারিকে প্রাপ্ত নম্বর (ঐচ্ছিক)

  behavioralMarks?: number; // আচরণগত的最高 নম্বর (প্রাইমারির জন্য ২০)
  obtainedBehavioral?: number; // আচরণগত-এ প্রাপ্ত নম্বর

  obtainedAcademic: number; // Written + MCQ + Practical এর যোগফল
  obtainedTotal: number; // obtainedAcademic + obtainedBehavioral
  grade: string;
  gpa: number;
  isPassed: boolean;
}

export interface ISummary {
  totalSubjects: number;
  passedSubjects: number;
  failedSubjects: number;
  totalObtainedMarks: number;
  totalMaxMarks: number;
  overallPercentage: number;
  averageGPA: number;
  finalGrade: string;
  isPassed: boolean;
}

export interface IResult extends Document {
  studentId: Types.ObjectId;
  examId: Types.ObjectId;
  academicYear: string;
  className: string;
  studentSnapshot: IStudentSnapshot;
  examSnapshot: IExamSnapshot;
  behavioralData?: IBehavioralData; // ✅ ৬ষ্ঠ-১০ম এর জন্য Optional
  subjectResults: ISubjectResult[];
  summary: ISummary;
  status: "draft" | "published";
  publishedAt?: Date;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== SEARCH STUDENT TYPES ====================

export interface IStudentSearchQuery {
  className?: string;
  classRoll?: number | string;
  academicYear?: string;
  studentId?: string;
  group?:string;
}

export interface IStudentSearchResponse {
  _id: string;
  studentID: string;
  studentName: string;
  classRoll: number | string;
  className: string;
  section?: string; // ✅ ৬ষ্ঠ-১০ম এর জন্য জরুরি
  group?: string; // ✅ ৯ম-১০ম এর জন্য জরুরি
}
