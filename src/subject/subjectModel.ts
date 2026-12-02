import mongoose, { Schema } from "mongoose";
import {
  ISubjectMaster,
  IClassSubject,
  IMarkDistribution,
} from "./subjectTypes";

// ============================================================================
// 🎯 সাব-স্কিমা: মার্কস ডিস্ট্রিবিউশন
// ============================================================================
const MarkDistributionSchema = new Schema<IMarkDistribution>(
  {
    written: { type: Number, required: true, default: 0, min: 0 },
    mcq: { type: Number, default: 0, min: 0 },
    practical: { type: Number, default: 0, min: 0 },
    behavioral: { type: Number, default: 0, min: 0 },
  },
  { _id: false }, // সাব-ডকুমেন্টের জন্য আলাদা _id তৈরি হবে না
);

// ============================================================================
// 📚 স্কিমা ১: Subject Master (সকল বিষয়ের মূল তালিকা)
// ============================================================================
const SubjectMasterSchema = new Schema<ISubjectMaster>(
  {
    name: { type: String, required: true, trim: true },
    nameBn: { type: String, required: true, trim: true },
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    totalMarks: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ["active", "inactive"], default: "active" },
  },
  { timestamps: true },
);

// ============================================================================
// 🏫 স্কিমা ২: Class Subject (শ্রেণিভিত্তিক বিষয় নির্ধারণ)
// ============================================================================
const ClassSubjectSchema = new Schema<IClassSubject>(
  {
    classId: { type: String, required: true, trim: true },
    className: { type: String, required: true, trim: true },
    section: { type: String, enum: ["primary", "higher"], required: true },
    academicYear: { type: String, required: true, trim: true },

    subjects: [
      {
        subjectId: {
          type: Schema.Types.ObjectId,
          ref: "SubjectMaster",
          required: true,
        },
        order: { type: Number, default: 0 },
        isActive: { type: Boolean, default: true },

        // ✅ ক্লাসে অ্যাসাইন করার সময় নম্বর বিভাজন দেওয়া বাধ্যতামূলক
        markDistribution: { type: MarkDistributionSchema, required: true },
      },
    ],

    group: { type: String, default: undefined }, // গ্রুপ না থাকলে null
  },
  { timestamps: true },
);

// ============================================================================
// ⚡ ইনডেক্সিং (ডুপ্লিকেট কনফিগ এবং দ্রুত কোয়েরির জন্য)
// ============================================================================
SubjectMasterSchema.index({ code: 1 });
SubjectMasterSchema.index({ status: 1 });

// একই বছরে, একই ক্লাসের, একই গ্রুপের জন্য একটির বেশি কনফিগ থাকতে পারবে না
ClassSubjectSchema.index(
  { classId: 1, academicYear: 1, group: 1 },
  { unique: true },
);

export const SubjectMaster = mongoose.model<ISubjectMaster>(
  "SubjectMaster",
  SubjectMasterSchema,
);
export const ClassSubject = mongoose.model<IClassSubject>(
  "ClassSubject",
  ClassSubjectSchema,
);
