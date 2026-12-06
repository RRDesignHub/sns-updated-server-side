import { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import createHttpError from "http-errors";
import { IStudentSearchQuery, IStudentSearchResponse } from "./resultTypes";
import studentModel from "./../student/studentModel";
import { Exam } from "./../exam/examModel";
import { Result } from "./resultModel";
import { ClassSubject } from "./../subject/subjectModel";

// ============================================================================
// 🔍 ১. স্টুডেন্ট সার্চ API (রেজাল্ট তৈরি করার জন্য স্টুডেন্ট খোঁজা)
// ============================================================================
const searchStudent = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { className, classRoll, academicYear, studentId, group } =
      req.query as IStudentSearchQuery;

    let query: any = {};
    if (className && classRoll && academicYear) {
      query = { className, classRoll: classRoll, session: academicYear };
    } else if (studentId) {
      query = { studentID: studentId };
    } else {
      return next(
        createHttpError(400, "ক্লাস ও রোল অথবা শিক্ষার্থী আইডি প্রদান করুন"),
      );
    }

    const student = (await studentModel
      .findOne(query)
      .select(
        "_id studentID studentName classRoll className section group",
      )) as IStudentSearchResponse;

    if (!student) {
      return next(createHttpError(404, "শিক্ষার্থী পাওয়া যায়নি"));
    }

    res.status(200).json({
      success: true,
      data: {
        _id: student._id,
        studentID: student.studentID,
        studentName: student.studentName,
        classRoll: student.classRoll,
        className: student.className,
        classId: student.className,
        section: student.section,
        group: student.group || group,
      },
    });
  } catch (error: any) {
    return next(createHttpError(500, error.message));
  }
};

// ============================================================================
// 🧮 ২. হেল্পার ফাংশন (গ্রেড এবং GPA ক্যালকুলেশন)
// ============================================================================
const calculateGradeAndGPA = (percentage: number) => {
  if (percentage >= 80) return { grade: "A+", gpa: 5.0, isPassed: true };
  if (percentage >= 70) return { grade: "A", gpa: 4.0, isPassed: true };
  if (percentage >= 60) return { grade: "A-", gpa: 3.5, isPassed: true };
  if (percentage >= 50) return { grade: "B", gpa: 3.0, isPassed: true };
  if (percentage >= 40) return { grade: "C", gpa: 2.0, isPassed: true };
  if (percentage >= 33) return { grade: "D", gpa: 1.0, isPassed: true };
  return { grade: "F", gpa: 0.0, isPassed: false };
};

const isSubjectPassed = (totalMarks: number, obtainedTotal: number) => {
  const requiredTotal = Math.ceil((totalMarks * 33) / 100);
  return obtainedTotal >= requiredTotal;
};

// ============================================================================
// 🎯 ৩. রেজাল্ট তৈরি করা (Create Result)
// ============================================================================
const createResult = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const {
      studentId,
      examId,
      classId,
      academicYear,
      group,
      attendance,
      meetings,
      fees,
      discipline,
      subjects,
    } = req.body;

    // ✅ Vercel Type Fix
    const userId = (req.user as any)?.id || (req.user as any)?.sub;

    // ১. বেসিক ভ্যালিডেশন
    if (
      !studentId ||
      !examId ||
      !classId ||
      !academicYear ||
      !subjects?.length
    ) {
      return next(createHttpError(400, "প্রয়োজনীয় তথ্য অনুপস্থিত"));
    }

    // ২. স্টুডেন্ট ও পরীক্ষা খোঁজা
    const student = await studentModel.findById(studentId);
    if (!student) return next(createHttpError(404, "শিক্ষার্থী পাওয়া যায়নি"));

    const exam = await Exam.findById(examId);
    if (!exam) return next(createHttpError(404, "পরীক্ষা পাওয়া যায়নি"));

    // ৩. ক্লাস কনফিগারেশন
    const classConfig = await ClassSubject.findOne({
      $or: [{ classId: classId }, { className: classId }],
      academicYear,
      group: group || null,
    }).populate("subjects.subjectId");

    if (!classConfig) {
      return next(
        createHttpError(404, "এই ক্লাসের জন্য বিষয় নির্ধারণ করা হয়নি"),
      );
    }

    // ৪. ডুপ্লিকেট চেক
    const existingResult = await Result.findOne({
      studentId,
      examId,
      academicYear,
    });
    if (existingResult) {
      return next(
        createHttpError(
          409,
          "এই শিক্ষার্থীর জন্য এই পরীক্ষার ফলাফল ইতিমধ্যে বিদ্যমান",
        ),
      );
    }

    // ✅ ৫. আচরণগত নম্বর (শুধু প্রাইমারির জন্য)
    let totalBehavioralMarks = 0;
    let behavioralData: any = undefined;

    if (attendance && meetings && fees && discipline) {
      const attendanceMark =
        attendance.total > 0
          ? Math.round((attendance.present / attendance.total) * 5)
          : 0;
      const meetingMark =
        meetings.total > 0
          ? Math.round((meetings.attended / meetings.total) * 5)
          : 0;
      const feeMark =
        fees.total > 0 ? Math.round((fees.paid / fees.total) * 5) : 0;
      const disciplineMark = Math.round(discipline.obtained);

      totalBehavioralMarks =
        attendanceMark + meetingMark + feeMark + disciplineMark;

      behavioralData = {
        attendance: {
          present: attendance.present,
          total: attendance.total,
          marks: attendanceMark,
        },
        meetings: {
          attended: meetings.attended,
          total: meetings.total,
          marks: meetingMark,
        },
        fees: { paid: fees.paid, total: fees.total, marks: feeMark },
        discipline: {
          obtained: discipline.obtained,
          total: 5,
          marks: disciplineMark,
        },
        totalBehavioralMarks,
      };
    }

    // ৬. সাবজেক্ট ভিত্তিক রেজাল্ট ক্যালকুলেশন
    const subjectResults: any[] = []; // ✅ any[] যোগ করা হলো
    let totalObtained = 0;
    let totalMax = 0;
    let passedCount = 0;
    let failedCount = 0;
    let totalGPA = 0;

    for (const subjectData of subjects) {
      const classSubject = classConfig.subjects.find(
        (s: any) => s.subjectId._id.toString() === subjectData.subjectId,
      );
      if (!classSubject) {
        return next(
          createHttpError(
            404,
            `বিষয়টি পাওয়া যায়নি: ${subjectData.subjectId}`,
          ),
        );
      }

      const subject = classSubject.subjectId as any;
      const dist = {
        written: classSubject.markDistribution?.written || 0,
        mcq: classSubject.markDistribution?.mcq || 0,
        practical: classSubject.markDistribution?.practical || 0,
        behavioral: classSubject.markDistribution?.behavioral || 0,
      };

      // নম্বর ভ্যালিডেশন
      const obtainedWritten = subjectData.obtainedWritten || 0;
      const obtainedMcq = subjectData.obtainedMcq || 0;
      const obtainedPractical = subjectData.obtainedPractical || 0;

      if (obtainedWritten < 0 || obtainedWritten > dist.written) {
        return next(
          createHttpError(400, `${subject.nameBn} এর লিখিত নম্বর সঠিক নয়`),
        );
      }
      if (dist.mcq > 0 && (obtainedMcq < 0 || obtainedMcq > dist.mcq)) {
        return next(
          createHttpError(400, `${subject.nameBn} এর MCQ নম্বর সঠিক নয়`),
        );
      }
      if (
        dist.practical > 0 &&
        (obtainedPractical < 0 || obtainedPractical > dist.practical)
      ) {
        return next(
          createHttpError(400, `${subject.nameBn} এর ব্যবহারিক নম্বর সঠিক নয়`),
        );
      }

      // একাডেমিক টোটাল
      const obtainedAcademic =
        obtainedWritten + obtainedMcq + obtainedPractical;

      // ✅ আচরণগত নম্বর
      const obtainedBehavioral = dist.behavioral > 0 ? totalBehavioralMarks : 0;
      const obtainedTotal = obtainedAcademic + obtainedBehavioral;

      const percentage = Math.round((obtainedTotal / subject.totalMarks) * 100);
      const isPassed = isSubjectPassed(subject.totalMarks, obtainedTotal);
      const { grade, gpa } = isPassed
        ? calculateGradeAndGPA(percentage)
        : { grade: "F", gpa: 0.0 };

      totalObtained += obtainedTotal;
      totalMax += subject.totalMarks;
      totalGPA += gpa;
      if (isPassed) passedCount++;
      else failedCount++;

      subjectResults.push({
        subjectId: subject._id,
        name: subject.name,
        nameBn: subject.nameBn,
        code: subject.code,
        totalMarks: subject.totalMarks,

        writtenMarks: dist.written || 0,
        obtainedWritten,
        mcqMarks: dist.mcq || 0,
        obtainedMcq,
        practicalMarks: dist.practical || 0,
        obtainedPractical,
        behavioralMarks: dist.behavioral || 0,
        obtainedBehavioral,

        obtainedAcademic,
        obtainedTotal,
        grade,
        gpa,
        isPassed,
      });
    }

    // ৭. সামারি ক্যালকুলেশন
    const hasAnyFailed = failedCount > 0;
    const averageGPA = hasAnyFailed
      ? 0.0
      : Number((totalGPA / subjectResults.length).toFixed(2));
    const overallPercentage =
      totalMax > 0 ? Math.round((totalObtained / totalMax) * 100) : 0;

    let finalGradeLetter = "F";
    if (!hasAnyFailed) {
      if (averageGPA >= 5.0) finalGradeLetter = "A+";
      else if (averageGPA >= 4.0) finalGradeLetter = "A";
      else if (averageGPA >= 3.5) finalGradeLetter = "A-";
      else if (averageGPA >= 3.0) finalGradeLetter = "B";
      else if (averageGPA >= 2.0) finalGradeLetter = "C";
      else if (averageGPA >= 1.0) finalGradeLetter = "D";
    }

    const summary = {
      totalSubjects: subjectResults.length,
      passedSubjects: passedCount,
      failedSubjects: failedCount,
      totalObtainedMarks: totalObtained,
      totalMaxMarks: totalMax,
      overallPercentage,
      averageGPA,
      finalGrade: finalGradeLetter,
      isPassed: !hasAnyFailed,
    };

    // ৮. ডাটাবেসে সেভ
    const newResult = await Result.create({
      studentId,
      examId,
      academicYear,
      className: student.className,
      studentSnapshot: {
        studentId: student.studentID,
        studentName: student.studentName,
        classRoll: student.classRoll,
        className: student.className,
      },
      examSnapshot: {
        examId: exam._id,
        name: exam.name,
        examType: exam.examType,
      },
      behavioralData, // প্রাইমারি হলে থাকবে, হাই স্কুল হলে undefined
      subjectResults,
      summary,
      status: "draft",
      createdBy: userId,
    });

    res.status(201).json({
      success: true,
      message: "ফলাফল সফলভাবে সংরক্ষণ করা হয়েছে",
      data: newResult,
    });
  } catch (error: any) {
    if (error.code === 11000) {
      return next(
        createHttpError(
          409,
          "এই শিক্ষার্থীর জন্য এই পরীক্ষার ফলাফল ইতিমধ্যে বিদ্যমান",
        ),
      );
    }
    console.error("Create result error:", error);
    return next(createHttpError(500, "ফলাফল সংরক্ষণ করতে ব্যর্থ হয়েছে।"));
  }
};

// ============================================================================
// 📊 ৪. ফিল্টার করে রেজাল্ট দেখা (Get Filtered Results)
// ============================================================================

export const getFilteredResults = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { className, academicYear, examId, status } = req.query;
    const filter: any = {};

    if (className && String(className).trim() !== "") {
      filter.className = String(className).trim();
    }
    if (academicYear && String(academicYear).trim() !== "") {
      filter.academicYear = String(academicYear).trim();
    }
    if (status && String(status).trim() !== "") {
      filter.status = String(status).trim();
    }

    // ✅ হাইয়ার রেজাল্ট ফিক্স: examId স্ট্রিং এবং ObjectId দুটোই চেক করবে
    if (examId && String(examId).trim() !== "") {
      const examIdStr = String(examId).trim();
      const orConditions: any[] = [
        { examId: examIdStr },
        { "examSnapshot.examId": examIdStr },
      ];

      // যদি MongoDB ObjectId হয়ে থাকে
      if (mongoose.Types.ObjectId.isValid(examIdStr)) {
        orConditions.push({ examId: new mongoose.Types.ObjectId(examIdStr) });
        orConditions.push({
          "examSnapshot.examId": new mongoose.Types.ObjectId(examIdStr),
        });
      }
      filter.$or = orConditions;
    }

    if (Object.keys(filter).length === 0) {
      return res
        .status(200)
        .json({ success: true, data: [], message: "No filters provided" });
    }

    const results = await Result.find(filter);

    // রোল অনুযায়ী সাজানো (Safe parseInt)
    const sortedByRoll = [...results].sort((a, b) => {
      const rollA =
        parseInt(String(a.studentSnapshot?.classRoll || "0"), 10) || 0;
      const rollB =
        parseInt(String(b.studentSnapshot?.classRoll || "0"), 10) || 0;
      return rollA - rollB;
    });

    // পজিশন ক্যালকুলেশন
    const sortedByMarks = [...results].sort((a, b) => {
      const gpaA = Number(a.summary?.averageGPA ?? 0);
      const gpaB = Number(b.summary?.averageGPA ?? 0);
      if (gpaA !== gpaB) return gpaB - gpaA;

      const marksA = Number(a.summary?.totalObtainedMarks ?? 0);
      const marksB = Number(b.summary?.totalObtainedMarks ?? 0);
      return marksB - marksA;
    });

    const positionMap = new Map<string, number>();
    sortedByMarks.forEach((result, index) => {
      positionMap.set(result._id.toString(), index + 1);
    });

    const formattedResults = sortedByRoll.map((result) => ({
      _id: result._id,
      studentName: result.studentSnapshot?.studentName || "",
      studentRoll: result.studentSnapshot?.classRoll || "",
      examName: result.examSnapshot?.name || "",
      totalObtained: Number(result.summary?.totalObtainedMarks ?? 0),
      totalMax: Number(result.summary?.totalMaxMarks ?? 0),
      percentage: Number(result.summary?.overallPercentage ?? 0),
      grade: result.summary?.finalGrade ?? "-",
      gpa: Number(result.summary?.averageGPA ?? 0),
      status: result.status,
      createdAt: result.createdAt,
      position: positionMap.get(result._id.toString()) || 0,
      isFailed: result.summary?.isPassed === false,
    }));

    return res.status(200).json({
      success: true,
      data: formattedResults,
      count: formattedResults.length,
    });
  } catch (error: any) {
    console.error("getFilteredResults error:", error);
    return next(createHttpError(500, "ফলাফল আনতে ব্যর্থ হয়েছে"));
  }
};

// ============================================================================
// 🗑️ ৫. রেজাল্ট ডিলিট (Delete Result)
// ============================================================================

export const deleteResult = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await Result.findByIdAndDelete(req.params.id);
    if (!result) return next(createHttpError(404, "ফলাফল পাওয়া যায়নি"));
    res.status(200).json({ success: true, message: "ফলাফল মুছে ফেলা হয়েছে" });
  } catch (error: any) {
    return next(createHttpError(500, "ফলাফল মুছতে ব্যর্থ হয়েছে"));
  }
};

// ============================================================================
// 🖨️ ৬. একটি নির্দিষ্ট রেজাল্ট দেখা (Get Result by ID)
// ============================================================================
export const getResultById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await Result.findById(req.params.id);
    if (!result) return next(createHttpError(404, "ফলাফল পাওয়া যায়নি"));
    res.status(200).json({ success: true, data: result });
  } catch (error: any) {
    return next(createHttpError(500, "ফলাফল আনতে ব্যর্থ হয়েছে"));
  }
};

// ============================================================================
// 🏆 ৭. ফাইনাল ইভ্যালুয়েশন (Aggregate 4 Semesters - Primary Only)
// ============================================================================
export const getAggregateResultsByClass = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { className, academicYear } = req.query;

    if (!className || !academicYear) {
      return next(
        createHttpError(400, "শ্রেণি এবং শিক্ষাবর্ষ উভয়ই প্রদান করুন"),
      );
    }

    const allResults = await Result.find({ className, academicYear });

    if (!allResults.length) {
      return res
        .status(200)
        .json({ success: true, data: [], message: "কোন ফলাফল পাওয়া যায়নি" });
    }

    const examIds = [...new Set(allResults.map((r) => r.examId.toString()))];
    const exams = await Exam.find({ _id: { $in: examIds } }).select(
      "name startDate academicYear",
    );
    const examMap = new Map(exams.map((e) => [e._id.toString(), e]));

    const groupedByStudent = new Map<string, typeof allResults>();
    allResults.forEach((r) => {
      const sid = r.studentId.toString();
      if (!groupedByStudent.has(sid)) groupedByStudent.set(sid, []);
      groupedByStudent.get(sid)!.push(r);
    });

    const aggregateResults: any[] = [];

    for (const [studentId, studentResults] of groupedByStudent) {
      if (studentResults.length !== 4) continue;

      const sortedSemesters = [...studentResults].sort((a, b) => {
        const aExam = examMap.get(a.examId.toString());
        const bExam = examMap.get(b.examId.toString());
        const aDate = aExam?.startDate
          ? new Date(aExam.startDate).getTime()
          : 0;
        const bDate = bExam?.startDate
          ? new Date(bExam.startDate).getTime()
          : 0;
        return aDate - bDate;
      });

      const latestResult = sortedSemesters[sortedSemesters.length - 1];

      const behavioralTableData = sortedSemesters.map((result, index) => {
        return {
          semesterName: `${index + 1}${index === 0 ? "ম" : index === 1 ? "য়" : index === 2 ? "য়" : "র্থ"} সেমিস্টার`,
          attendance: result.behavioralData?.attendance?.marks || 0,
          meetings: result.behavioralData?.meetings?.marks || 0,
          fees: result.behavioralData?.fees?.marks || 0,
          discipline: result.behavioralData?.discipline?.marks || 0,
          total: result.behavioralData?.totalBehavioralMarks || 0,
        };
      });

      const subjectMarksMap = new Map<string, any>();

      for (let i = 0; i < sortedSemesters.length; i++) {
        const result = sortedSemesters[i];
        for (const sub of result.subjectResults) {
          // ✅ সাবজেক্ট আইডি বা কোড ইস্যু ফিক্স: nameBn এবং totalMarks দিয়ে ম্যাচ করছি
          const subjectKey = `${sub.nameBn.trim()}-${sub.totalMarks}`;

          if (!subjectMarksMap.has(subjectKey)) {
            subjectMarksMap.set(subjectKey, {
              subjectId: sub.subjectId,
              name: sub.name,
              nameBn: sub.nameBn,
              code: sub.code,
              totalMarks: sub.totalMarks,
              semesterMarks: [0, 0, 0, 0],
            });
          }
          const entry = subjectMarksMap.get(subjectKey)!;
          entry.semesterMarks[i] = sub.obtainedTotal;
        }
      }

      const subjectResults: any[] = [];
      let totalAverageObtained = 0;
      let totalMaxMarks = 0;
      let totalGPA = 0;
      let passedCount = 0;
      let failedCount = 0;

      for (const [, subInfo] of subjectMarksMap) {
        const validMarks = subInfo.semesterMarks.filter(
          (m: any) => m !== null && m !== undefined,
        ) as number[];
        if (validMarks.length === 0) continue;

        const sumMarks = validMarks.reduce((a, b) => a + b, 0);
        const avgMarks = sumMarks / 4;

        const percentage = Math.round((avgMarks / subInfo.totalMarks) * 100);
        const passMarks = Math.ceil((subInfo.totalMarks * 33) / 100);
        const isPassed = Math.round(avgMarks) >= passMarks;

        let grade = "F";
        let gpa = 0;
        if (isPassed) {
          const gi = calculateGradeAndGPA(percentage);
          grade = gi.grade;
          gpa = gi.gpa;
        }

        subjectResults.push({
          subjectId: subInfo.subjectId,
          name: subInfo.name,
          nameBn: subInfo.nameBn,
          code: subInfo.code,
          totalMarks: subInfo.totalMarks,
          semesterMarks: subInfo.semesterMarks,
          averageMarks: Number(avgMarks.toFixed(2)),
          percentage,
          grade,
          gpa,
          isPassed,
        });

        totalAverageObtained += avgMarks;
        totalMaxMarks += subInfo.totalMarks;
        totalGPA += gpa;

        if (isPassed) passedCount++;
        else failedCount++;
      }

      const hasAnyFailed = failedCount > 0;
      const overallPercentage =
        totalMaxMarks > 0
          ? Number(((totalAverageObtained / totalMaxMarks) * 100).toFixed(2))
          : 0;

      let finalGrade = "F";
      let averageGPA = 0;
      let isOverallPassed = false;

      if (!hasAnyFailed && subjectResults.length > 0) {
        averageGPA = totalGPA / subjectResults.length;
        if (averageGPA >= 5.0) finalGrade = "A+";
        else if (averageGPA >= 4.0) finalGrade = "A";
        else if (averageGPA >= 3.5) finalGrade = "A-";
        else if (averageGPA >= 3.0) finalGrade = "B";
        else if (averageGPA >= 2.0) finalGrade = "C";
        else if (averageGPA >= 1.0) finalGrade = "D";
        else finalGrade = "F";
        isOverallPassed = true;
      }

      aggregateResults.push({
        studentId,
        studentSnapshot: latestResult.studentSnapshot,
        semesters: sortedSemesters.map((r, idx) => ({
          semesterNumber: idx + 1,
          resultId: r._id,
          examId: r.examId,
          examName: r.examSnapshot.name,
        })),
        behavioralTableData,
        subjectResults,
        summary: {
          totalSubjects: subjectResults.length,
          passedSubjects: passedCount,
          failedSubjects: failedCount,
          totalObtained: Number(totalAverageObtained.toFixed(2)),
          totalMax: totalMaxMarks,
          overallPercentage,
          averageGPA: Number(averageGPA.toFixed(2)),
          finalGrade,
          isPassed: isOverallPassed,
        },
      });
    }

    const sortedForRank = [...aggregateResults].sort((a, b) => {
      if (a.summary.isPassed !== b.summary.isPassed)
        return a.summary.isPassed ? -1 : 1;
      if (a.summary.averageGPA !== b.summary.averageGPA)
        return b.summary.averageGPA - a.summary.averageGPA;
      return b.summary.totalObtained - a.summary.totalObtained;
    });

    const positionMap = new Map<string, number>();
    let currentRank = 0;
    sortedForRank.forEach((r) => {
      if (r.summary.isPassed) {
        currentRank++;
        positionMap.set(r.studentId, currentRank);
      }
    });

    const withPosition = aggregateResults.map((r) => ({
      ...r,
      position: positionMap.get(r.studentId) || 0,
    }));

    withPosition.sort((a, b) => {
      const rollA = parseInt(a.studentSnapshot.classRoll) || 0;
      const rollB = parseInt(b.studentSnapshot.classRoll) || 0;
      return rollA - rollB;
    });

    res.status(200).json({
      success: true,
      data: withPosition,
      count: withPosition.length,
      message: `${withPosition.length} জন শিক্ষার্থীর সামগ্রিক ফলাফল পাওয়া গেছে`,
    });
  } catch (error: any) {
    console.error("Aggregate error:", error);
    return next(createHttpError(500, "সামগ্রিক ফলাফল আনতে ব্যর্থ হয়েছে"));
  }
};

// ============================================================================
// 🌍 ৮. পাবলিক সাইটের জন্য রেজাল্ট সার্চ
// ============================================================================
const getHeadTeacherMessage = (isPassed: boolean, gpa: number): string => {
  if (!isPassed)
    return "হতাশ হয়ো না। প্রতিটি ব্যর্থতা সফলতার পথ তৈরি করে। পরিশ্রম করে আবার চেষ্টা করো — ইনশাআল্লাহ সফল হবে।";
  if (gpa >= 5.0)
    return "অসাধারণ ফলাফল! তোমার এই ধারাবাহিকতা ও পরিশ্রম সত্যিই প্রশংসনীয়। এভাবেই এগিয়ে যাও — ভবিষ্যৎ তোমার জন্য অপেক্ষা করছে।";
  if (gpa >= 4.0)
    return "খুব ভালো করেছ! তুমি সঠিক পথেই আছো। আরও একটু চেষ্টা করলেই অসাধারণ উচ্চতায় পৌঁছাবে।";
  if (gpa >= 3.5)
    return "ভালো ফলাফল করেছ। নিয়মিত পড়াশোনা চালিয়ে যাও — সাফল্য তোমার হাতছানি দিচ্ছে।";
  if (gpa >= 3.0)
    return "মোটামুটি ভালো করেছ। আরও একটু মনোযোগ ও পরিশ্রম দিলে তোমার ফলাফল আরও উন্নত হবে।";
  if (gpa >= 2.0)
    return "তোমাকে আরও পরিশ্রম করতে হবে। হতাশ না হয়ে মন দিয়ে পড়াশোনা করো — সফলতা আসবেই।";
  return "পরিশ্রমই সফলতার চাবিকাঠি। নিরাশ না হয়ে আরও গুরুত্বের সাথে পড়াশোনা শুরু করো।";
};

export const publicSearchResult = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { className, classRoll, examName, academicYear } = req.query;

    if (!className || !classRoll || !examName) {
      return next(
        createHttpError(400, "শ্রেণি, রোল এবং পরীক্ষার নাম প্রদান করুন"),
      );
    }

    const query: any = {
      className: String(className).trim(),
      "studentSnapshot.classRoll": String(classRoll).trim(),
      "examSnapshot.name": String(examName).trim(),
    };
    if (academicYear) query.academicYear = String(academicYear).trim();

    const result = await Result.findOne(query);
    if (!result)
      return next(
        createHttpError(404, "এই তথ্য অনুযায়ী কোনো ফলাফল পাওয়া যায়নি।"),
      );

    const headTeacherMessage = getHeadTeacherMessage(
      result.summary.isPassed,
      result.summary.averageGPA,
    );

    res.status(200).json({
      success: true,
      data: {
        studentSnapshot: {
          studentName: result.studentSnapshot.studentName,
          className: result.studentSnapshot.className,
          classRoll: result.studentSnapshot.classRoll,
        },
        examSnapshot: { name: result.examSnapshot.name },
        academicYear: result.academicYear,
        subjectResults: result.subjectResults.map((s) => ({
          nameBn: s.nameBn,
          obtainedTotal: s.obtainedTotal,
          totalMarks: s.totalMarks,
          grade: s.grade,
        })),
        summary: {
          totalObtainedMarks: result.summary.totalObtainedMarks,
          totalMaxMarks: result.summary.totalMaxMarks,
          overallPercentage: result.summary.overallPercentage,
          averageGPA: result.summary.averageGPA,
          finalGrade: result.summary.finalGrade,
          isPassed: result.summary.isPassed,
        },
        headTeacherMessage,
      },
    });
  } catch (error: any) {
    return next(createHttpError(500, "ফলাফল আনতে ব্যর্থ হয়েছে"));
  }
};

export { searchStudent, createResult };
