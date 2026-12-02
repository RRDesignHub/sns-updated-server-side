import mongoose, { Schema } from "mongoose";
import { IResult } from "./resultTypes";

const resultSchema = new Schema<IResult>(
  {
    studentId: {
      type: Schema.Types.ObjectId,
      ref: "Student",
      required: true,
      index: true,
    },
    examId: {
      type: Schema.Types.ObjectId,
      ref: "Exam",
      required: true,
      index: true,
    },
    academicYear: { type: String, required: true },
    className: { type: String, required: true },

    studentSnapshot: {
      studentId: { type: String, required: true },
      studentName: { type: String, required: true },
      classRoll: { type: String, required: true },
      className: { type: String, required: true },
    },

    examSnapshot: {
      examId: { type: Schema.Types.ObjectId, ref: "Exam", required: true },
      name: { type: String, required: true },
      examType: {
        type: String,
        enum: ["semester", "yearly", "test", "pre-test", "model-test"],
        required: true,
      },
    },

    // ✅ ৬ষ্ঠ-১০ম এর জন্য ডাটা না পাঠালেও সমস্যা নেই
    behavioralData: {
      attendance: { present: Number, total: Number, marks: Number },
      meetings: { attended: Number, total: Number, marks: Number },
      fees: { paid: Number, total: Number, marks: Number },
      discipline: { obtained: Number, total: Number, marks: Number },
      totalBehavioralMarks: Number,
    },

    // ✅ নতুন ডাইনামিক সাবজেক্ট রেজাল্ট স্ট্রাকচার
    subjectResults: [
      {
        subjectId: {
          type: Schema.Types.ObjectId,
          ref: "SubjectMaster",
          required: true,
        },
        name: { type: String, required: true },
        nameBn: { type: String, required: true },
        code: { type: String, required: true },
        totalMarks: { type: Number, required: true },

        writtenMarks: { type: Number, required: true },
        obtainedWritten: { type: Number, required: true, min: 0 },

        mcqMarks: { type: Number, default: 0 },
        obtainedMcq: { type: Number, default: 0, min: 0 },

        practicalMarks: { type: Number, default: 0 },
        obtainedPractical: { type: Number, default: 0, min: 0 },

        behavioralMarks: { type: Number, default: 0 },
        obtainedBehavioral: { type: Number, default: 0 },

        obtainedAcademic: { type: Number, required: true, min: 0 },
        obtainedTotal: { type: Number, required: true, min: 0 },

        grade: { type: String, required: true },
        gpa: { type: Number, required: true, min: 0, max: 5 },
        isPassed: { type: Boolean, required: true },
      },
    ],

    summary: {
      totalSubjects: { type: Number, required: true },
      passedSubjects: { type: Number, required: true },
      failedSubjects: { type: Number, required: true },
      totalObtainedMarks: { type: Number, required: true },
      totalMaxMarks: { type: Number, required: true },
      overallPercentage: { type: Number, required: true },
      averageGPA: { type: Number, required: true, min: 0, max: 5 },
      finalGrade: { type: String, required: true },
      isPassed: { type: Boolean, required: true },
    },

    status: { type: String, enum: ["draft", "published"], default: "draft" },
    publishedAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

resultSchema.index({ studentId: 1, examId: 1 }, { unique: true });
resultSchema.index({ className: 1, academicYear: 1 });
resultSchema.index({ examId: 1, className: 1 });

export const Result = mongoose.model<IResult>("Result", resultSchema);
