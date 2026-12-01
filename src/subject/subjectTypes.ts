import { Document, Types } from "mongoose";

// ============================================================================
// 🎯 মার্কস ডিস্ট্রিবিউশন (নম্বর বিভাজন)
// এটি ডাইনামিক, তাই যেকোনো নতুন নম্বর প্যাটার্ন (যেমন: ৪০+১০+৫০) ভবিষ্যতে সহজেই
// এই স্ট্রাকচারে ফিট হবে কোনো কোড চেঞ্জ ছাড়াই।
// ============================================================================
export interface IMarkDistribution {
  written: number; // লিখিত
  mcq?: number; // বহুনির্বাচনি
  practical?: number; // ব্যবহারিক
  behavioral?: number; // আচরণগত
}

// ============================================================================
// 📚 সাবজেক্ট মাস্টার (শুধুমাত্র বিষয়ের মূল তালিকা)
// এখানে কোনো নম্বর বিভাজন থাকবে না। শুধু বিষয়ের নাম, কোড ও মোট নম্বর থাকবে।
// ============================================================================
export interface ISubjectMaster extends Document {
  name: string; // ইংরেজি নাম: "Bangla 1st Paper"
  nameBn: string; // বাংলা নাম: "বাংলা ১ম পত্র"
  code: string; // ইউনিক কোড: "BAN-101"
  totalMarks: number; // মোট নম্বর (৫০, ১০০, ৭৫ ইত্যাদি)
  status: "active" | "inactive";
  createdAt?: Date;
  updatedAt?: Date;
}

// ============================================================================
// 🏫 ক্লাসে অ্যাসাইন করা বিষয়ের ইন্টারফেস
// ============================================================================
export interface IAssignedSubject {
  subjectId: Types.ObjectId; // SubjectMaster এর রেফারেন্স
  order: number; // রেজাল্টে বিষয়ের সিরিয়াল
  isActive: boolean; // এই ক্লাসের জন্য চালু কি না

  // ✅ এখানেই নম্বর বিভাজন বাধ্যতামূলক (Mandatory) করা হলো
  // কারণ একই বাংলা বিষয় প্রাইমারিতে ৮০+২০, হাই স্কুলে ৭০+৩০ হতে পারে।
  markDistribution: IMarkDistribution;
}

// ============================================================================
// 🏫 ক্লাস সাবজেক্ট (শ্রেণিভিত্তিক বিষয় নির্ধারণ)
// ============================================================================
export interface IClassSubject extends Document {
  classId: string; // "class-6"
  className: string; // "ষষ্ঠ শ্রেণি"
  section: "primary" | "higher";
  academicYear: string; // "2026"
  subjects: IAssignedSubject[];
  group?: string; // ৯ম-১০ম এর জন্য: Science, Commerce, Arts
  createdAt?: Date;
  updatedAt?: Date;
}
