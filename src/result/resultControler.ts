import { NextFunction, Request, Response } from "express";
import createHttpError from "http-errors";
import {
  IPopulatedSubject,
  IStudentSearchQuery,
  IStudentSearchResponse,
} from "./resultTypes";
import studentModel from "./../student/studentModel";
import { Exam } from "./../exam/examModel";
import { Result } from "./resultModel";
import { ClassSubject } from "./../subject/subjectModel";
// ==================== SEARCH STUDENT API ====================

const searchStudent = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { className, classRoll, academicYear, studentId } =
      req.query as IStudentSearchQuery;

    let query: any = {};
    if (className && classRoll && academicYear) {
      query = { className, classRoll: classRoll, session: academicYear };
    } else if (studentId) {
      query = { studentID: studentId };
    } else {
      const error = createHttpError(
        400,
        "ক্লাস ও রোল অথবা শিক্ষার্থী আইডি প্রদান করুন",
      );
      return next(error);
    }

    const student = (await studentModel
      .findOne(query)
      .select(
        "_id studentID studentName classRoll className",
      )) as IStudentSearchResponse;

    if (!student) {
      const error = createHttpError(404, "শিক্ষার্থী পাওয়া যায়নি");
      return next(error);
    }

    res.status(200).json({
      success: true,
      data: {
        _id: student._id,
        studentID: student.studentID,
        studentName: student.studentName,
        classRoll: student.classRoll,
        className: student.className,
        classId: student.classId,
        section: student.section,
      },
    });
  } catch (error: any) {
    return next(createHttpError(500, error.message));
  }
};

//==================== helping functions for creating result  ====================

// Calculate grade and GPA based on percentage (INTEGER)
const calculateGradeAndGPA = (
  percentage: number,
): { grade: string; gpa: number; isPassed: boolean } => {
  if (percentage >= 80) return { grade: "A+", gpa: 5.0, isPassed: true };
  if (percentage >= 70) return { grade: "A", gpa: 4.0, isPassed: true };
  if (percentage >= 60) return { grade: "A-", gpa: 3.5, isPassed: true };
  if (percentage >= 50) return { grade: "B", gpa: 3.0, isPassed: true };
  if (percentage >= 40) return { grade: "C", gpa: 2.0, isPassed: true };
  if (percentage >= 33) return { grade: "D", gpa: 1.0, isPassed: true };
  return { grade: "F", gpa: 0.0, isPassed: false };
};

// ✅ SIMPLIFIED: Only check total marks (33% of total)
const isSubjectPassed = (
  totalMarks: number,
  obtainedTotal: number,
): boolean => {
  const passPercent = 33;
  const requiredTotal = Math.ceil((totalMarks * passPercent) / 100);
  return obtainedTotal >= requiredTotal;
};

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
      attendance,
      meetings,
      fees,
      discipline,
      subjects,
    } = req.body;

    const userId = req.user?.id || (req.user as any)?.sub;

    // ========== VALIDATION - Check required fields ==========
    if (!studentId) {
      const error = createHttpError(400, "শিক্ষার্থীর আইডি প্রদান করুন");
      return next(error);
    }

    if (!examId) {
      const error = createHttpError(400, "পরীক্ষার আইডি প্রদান করুন");
      return next(error);
    }

    if (
      !attendance ||
      typeof attendance.present !== "number" ||
      typeof attendance.total !== "number"
    ) {
      const error = createHttpError(400, "সঠিক উপস্থিতির তথ্য প্রদান করুন");
      return next(error);
    }

    if (
      !meetings ||
      typeof meetings.attended !== "number" ||
      typeof meetings.total !== "number"
    ) {
      const error = createHttpError(400, "সঠিক অভিভাবক সভার তথ্য প্রদান করুন");
      return next(error);
    }

    if (
      !fees ||
      typeof fees.paid !== "number" ||
      typeof fees.total !== "number"
    ) {
      const error = createHttpError(400, "সঠিক ফি প্রদানের তথ্য প্রদান করুন");
      return next(error);
    }

    if (!discipline || typeof discipline.obtained !== "number") {
      const error = createHttpError(400, "সঠিক শৃঙ্খলা মার্ক প্রদান করুন");
      return next(error);
    }

    if (!subjects || !Array.isArray(subjects) || subjects.length === 0) {
      const error = createHttpError(400, "বিষয়ভিত্তিক নম্বর প্রদান করুন");
      return next(error);
    }

    // ========== VALIDATION - Check values range ==========
    if (attendance.present < 0 || attendance.present > attendance.total) {
      const error = createHttpError(400, "উপস্থিতির সংখ্যা সঠিক নয়");
      return next(error);
    }

    if (meetings.attended < 0 || meetings.attended > meetings.total) {
      const error = createHttpError(
        400,
        "অভিভাবক সভায় উপস্থিতির সংখ্যা সঠিক নয়",
      );
      return next(error);
    }

    if (fees.paid < 0 || fees.paid > fees.total) {
      const error = createHttpError(400, "ফি প্রদানের মাস সংখ্যা সঠিক নয়");
      return next(error);
    }

    if (discipline.obtained < 0 || discipline.obtained > 5) {
      const error = createHttpError(400, "শৃঙ্খলা মার্ক ০-৫ এর মধ্যে হতে হবে");
      return next(error);
    }

    // ========== FIND STUDENT ==========
    const student = await studentModel.findById(studentId);
    if (!student) {
      const error = createHttpError(404, "শিক্ষার্থী পাওয়া যায়নি");
      return next(error);
    }

    // ========== FIND EXAM ==========
    const exam = await Exam.findById(examId);
    if (!exam) {
      const error = createHttpError(404, "পরীক্ষা পাওয়া যায়নি");
      return next(error);
    }

    // ========== CHECK FOR DUPLICATE RESULT ==========
    const existingResult = await Result.findOne({
      studentId,
      examId,
      academicYear: academicYear || exam.academicYear,
    });

    if (existingResult) {
      const error = createHttpError(
        409,
        "এই শিক্ষার্থীর জন্য এই পরীক্ষার ফলাফল ইতিমধ্যে বিদ্যমান",
      );
      return next(error);
    }

    // ========== GET CLASS SUBJECTS ==========
    const classConfig = await ClassSubject.findOne({
      classId: classId,
      academicYear: academicYear || exam.academicYear,
    }).populate("subjects.subjectId");

    if (!classConfig) {
      const error = createHttpError(
        404,
        "এই ক্লাসের জন্য বিষয় নির্ধারণ করা হয়নি",
      );
      return next(error);
    }

    // ========== CALCULATE GLOBAL BEHAVIORAL MARKS (20 marks total) ==========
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
    const totalBehavioralMarks =
      attendanceMark + meetingMark + feeMark + disciplineMark;

    // ========== CALCULATE SUBJECT RESULTS ==========
    const subjectResults = [];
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
        const error = createHttpError(
          404,
          `বিষয়টি পাওয়া যায়নি: ${subjectData.subjectId}`,
        );
        return next(error);
      }

      const subject = classSubject.subjectId as unknown as IPopulatedSubject;
      const customConfig = {
        totalMarks: 0,
        academicMarks: 0,
        behavioralMarks: 0,
      }; //classSubject.customConfig

      const totalSubjectMarks = customConfig?.totalMarks || subject.totalMarks;
      const academicMax = customConfig?.academicMarks || subject.academicMarks;
      const behavioralMax =
        customConfig?.behavioralMarks || subject.behavioralMarks;

      // Validate academic marks
      if (
        subjectData.obtainedAcademic < 0 ||
        subjectData.obtainedAcademic > academicMax
      ) {
        const error = createHttpError(
          400,
          `${subject.nameBn} এর একাডেমিক নম্বর সঠিক নয়`,
        );
        return next(error);
      }

      const obtainedAcademic = Math.round(subjectData.obtainedAcademic);

      // Calculate total obtained marks
      let obtainedTotal;
      let obtainedBehavioral = 0;

      if (totalSubjectMarks === 100) {
        obtainedBehavioral = totalBehavioralMarks;
        obtainedTotal = Math.round(obtainedAcademic + obtainedBehavioral);
      } else {
        obtainedTotal = Math.round(obtainedAcademic);
      }

      // Calculate percentage
      const percentage = Math.round((obtainedTotal / totalSubjectMarks) * 100);

      // ✅ Check if passed based on TOTAL marks only
      const isPassed = isSubjectPassed(totalSubjectMarks, obtainedTotal);

      let grade = "F";
      let gpa = 0.0;

      if (isPassed) {
        // ✅ Only calculate grade if passed
        const gradeInfo = calculateGradeAndGPA(percentage);
        grade = gradeInfo.grade;
        gpa = gradeInfo.gpa;
      } else {
        // ✅ Failed subject - grade F, GPA 0
        grade = "F";
        gpa = 0.0;
      }

      totalObtained += obtainedTotal;
      totalMax += totalSubjectMarks;

      if (isPassed) {
        passedCount++;
      } else {
        failedCount++;
      }
      totalGPA += gpa;

      subjectResults.push({
        subjectId: subject._id,
        name: subject.name,
        nameBn: subject.nameBn,
        code: subject.code,
        totalMarks: totalSubjectMarks,
        academicMarks: academicMax,
        behavioralMarks: behavioralMax,
        obtainedAcademic,
        obtainedBehavioral,
        obtainedTotal,
        grade,
        gpa,
        isPassed,
        customConfig: customConfig
          ? {
              originalTotalMarks: subject.totalMarks,
              originalAcademicMarks: subject.academicMarks,
              originalBehavioralMarks: subject.behavioralMarks,
            }
          : undefined,
      });
    }

    // ========== CALCULATE SUMMARY ==========
    // ✅ Check if ANY subject failed
    const hasAnyFailed = failedCount > 0;

    let finalGrade = "";
    let averageGPA = 0;
    let isOverallPassed = false;

    if (hasAnyFailed) {
      // ✅ If any subject failed, overall result is FAIL
      finalGrade = "F";
      averageGPA = 0.0;
      isOverallPassed = false;
    } else {
      // ✅ Only calculate GPA if all subjects passed
      averageGPA =
        subjectResults.length > 0 ? totalGPA / subjectResults.length : 0;

      // Determine final grade based on average GPA
      if (averageGPA >= 5.0) finalGrade = "A+";
      else if (averageGPA >= 4.0) finalGrade = "A";
      else if (averageGPA >= 3.5) finalGrade = "A-";
      else if (averageGPA >= 3.0) finalGrade = "B";
      else if (averageGPA >= 2.0) finalGrade = "C";
      else if (averageGPA >= 1.0) finalGrade = "D";
      else finalGrade = "F";

      isOverallPassed = true;
    }

    const overallPercentage =
      totalMax > 0 ? Math.round((totalObtained / totalMax) * 100) : 0;

    const summary = {
      totalSubjects: subjectResults.length,
      passedSubjects: passedCount,
      failedSubjects: failedCount,
      totalObtainedMarks: totalObtained,
      totalMaxMarks: totalMax,
      overallPercentage,
      averageGPA: Number(averageGPA.toFixed(2)),
      finalGrade,
      isPassed: isOverallPassed,
    };

    // ========== CREATE RESULT DOCUMENT ==========
    const newResult = await Result.create({
      studentId,
      examId,
      academicYear: academicYear || exam.academicYear,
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
      behavioralData: {
        attendance: {
          present: attendance.present,
          total: attendance.total,
          marks: Number(attendanceMark.toFixed(2)),
        },
        meetings: {
          attended: meetings.attended,
          total: meetings.total,
          marks: Number(meetingMark.toFixed(2)),
        },
        fees: {
          paid: fees.paid,
          total: fees.total,
          marks: Number(feeMark.toFixed(2)),
        },
        discipline: {
          obtained: discipline.obtained,
          total: 5,
          marks: Number(disciplineMark.toFixed(2)),
        },
        totalBehavioralMarks: Number(totalBehavioralMarks.toFixed(2)),
      },
      subjectResults,
      summary,
      status: "draft",
      createdBy: userId,
    });

    // ========== SUCCESS RESPONSE ==========
    res.status(201).json({
      success: true,
      message: "ফলাফল সফলভাবে সংরক্ষণ করা হয়েছে",
      data: {
        _id: newResult?._id,
        studentName: student.studentName,
        examName: exam.name,
        totalObtained: summary.totalObtainedMarks,
        totalMax: summary.totalMaxMarks,
        grade: summary.finalGrade,
        status: newResult.status,
      },
    });
  } catch (error: any) {
    if (error.code === 11000) {
      const conflictError = createHttpError(
        409,
        "এই শিক্ষার্থীর জন্য এই পরীক্ষার ফলাফল ইতিমধ্যে বিদ্যমান",
      );
      return next(conflictError);
    }

    console.error("Create result error:", error);
    return next(
      createHttpError(
        500,
        "ফলাফল সংরক্ষণ করতে ব্যর্থ হয়েছে। দয়া করে আবার চেষ্টা করুন।",
      ),
    );
  }
};

// ==================== GET FILTERED RESULTS ====================
export const getFilteredResults = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { className, academicYear, examId, status } = req.query;

    // Build filter object
    let filter: any = {};

    if (className) filter.className = className;
    if (academicYear) filter.academicYear = academicYear;
    if (examId) filter.examId = examId;
    if (status) filter.status = status;

    // If no filters, return empty
    if (Object.keys(filter).length === 0) {
      return res.status(200).json({
        success: true,
        data: [],
        message: "No filters provided",
      });
    }

    const results = await Result.find(filter);

    // ✅ ১. রোল অনুযায়ী সাজানো (ছোট থেকে বড়)
    const sortedByRoll = [...results].sort((a, b) => {
      const rollA = parseInt(a.studentSnapshot?.classRoll) || 0;
      const rollB = parseInt(b.studentSnapshot?.classRoll) || 0;
      return rollA - rollB;
    });

    // ✅ ২. GPA এবং নম্বরের ভিত্তিতে পজিশন নির্ধারণ
    // প্রথমে GPA এবং নম্বর অনুযায়ী সাজানো
    const sortedByMarks = [...results].sort((a, b) => {
      // প্রথমে GPA দেখব (উল্টো ক্রমে - বেশি থেকে কম)
      if (a.summary.averageGPA !== b.summary.averageGPA) {
        return b.summary.averageGPA - a.summary.averageGPA;
      }
      // GPA সমান হলে মোট নম্বর দেখব
      return b.summary.totalObtainedMarks - a.summary.totalObtainedMarks;
    });

    // পজিশন ম্যাপ তৈরি
    const positionMap = new Map();
    sortedByMarks.forEach((result, index) => {
      positionMap.set(result._id.toString(), index + 1);
    });

    // ✅ ফরম্যাটেড রেসপন্স তৈরি
    const formattedResults = sortedByRoll.map((result) => {
      const resultId = result._id.toString();
      const gpa = result.summary.averageGPA;
      // const totalObtained = result.summary.totalObtainedMarks;

      // GPA 0 হলে (ফেল) বিশেষ হ্যান্ডলিং
      const isFailed = gpa === 0 && !result.summary.isPassed;

      return {
        _id: result._id,
        studentName: result.studentSnapshot?.studentName,
        studentRoll: result.studentSnapshot?.classRoll,
        examName: result.examSnapshot?.name,
        totalObtained: result.summary.totalObtainedMarks,
        totalMax: result.summary.totalMaxMarks,
        percentage: result.summary.overallPercentage,
        grade: result.summary.finalGrade,
        gpa: result.summary.averageGPA,
        status: result.status,
        createdAt: result.createdAt,
        position: positionMap.get(resultId) || 0, // ✅ পজিশন যোগ করা হলো
        isFailed, // ✅ ফেল হয়েছে কিনা
      };
    });

    res.status(200).json({
      success: true,
      data: formattedResults,
      count: formattedResults.length,
    });
  } catch (error: any) {
    console.error("Get filtered results error:", error);
    return next(createHttpError(500, "ফলাফল আনতে ব্যর্থ হয়েছে"));
  }
};

// ==================== DELETE RESULT ====================
export const deleteResult = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params;

    const result = await Result.findByIdAndDelete(id);

    if (!result) {
      const error = createHttpError(404, "ফলাফল পাওয়া যায়নি");
      return next(error);
    }

    res.status(200).json({
      success: true,
      message: "ফলাফল মুছে ফেলা হয়েছে",
    });
  } catch (error: any) {
    console.error("Delete result error:", error);
    return next(createHttpError(500, "ফলাফল মুছতে ব্যর্থ হয়েছে"));
  }
};

// ==================== GET SINGLE RESULT FOR PRINT ====================
export const getResultById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params;

    const result = await Result.findById(id)
      .populate("studentId", "studentName studentID classRoll className")
      .populate("examId", "name nameBn academicYear");

    if (!result) {
      const error = createHttpError(404, "ফলাফল পাওয়া যায়নি");
      return next(error);
    }

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error: any) {
    console.error("Get result by id error:", error);
    return next(createHttpError(500, "ফলাফল আনতে ব্যর্থ হয়েছে"));
  }
};

// consulated/combined result func:
// ==================== GET AGGREGATE RESULTS BY CLASS ====================
// ✅ Only aggregates students with EXACTLY 4 semester results
// ✅ Combines behavioral data across semesters
// ✅ Per-subject average + grade + GPA
// ✅ Position by averageGPA, tie-breaker: totalObtained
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

    // ---- Fetch all results for the class/year ----
    const allResults = await Result.find({ className, academicYear });

    if (!allResults.length) {
      return res.status(200).json({
        success: true,
        data: [],
        message: "কোন ফলাফল পাওয়া যায়নি",
      });
    }

    // ---- Fetch exams for chronological sorting ----
    const examIds = [...new Set(allResults.map((r) => r.examId.toString()))];
    const exams = await Exam.find({ _id: { $in: examIds } }).select(
      "name startDate academicYear",
    );
    const examMap = new Map(exams.map((e) => [e._id.toString(), e]));

    // ---- Group by student ----
    const groupedByStudent = new Map<string, typeof allResults>();
    allResults.forEach((r) => {
      const sid = r.studentId.toString();
      if (!groupedByStudent.has(sid)) groupedByStudent.set(sid, []);
      groupedByStudent.get(sid)!.push(r);
    });

    const aggregateResults: any[] = [];

    for (const [studentId, studentResults] of groupedByStudent) {
      // ✅ B: Only include students with EXACTLY 4 semesters
      if (studentResults.length !== 4) continue;

      // ✅ Sort semesters chronologically (startDate → name fallback)
      const sortedSemesters = [...studentResults].sort((a, b) => {
        const aExam = examMap.get(a.examId.toString());
        const bExam = examMap.get(b.examId.toString());
        const aDate = aExam?.startDate
          ? new Date(aExam.startDate).getTime()
          : 0;
        const bDate = bExam?.startDate
          ? new Date(bExam.startDate).getTime()
          : 0;
        if (aDate !== bDate) return aDate - bDate;
        return (aExam?.name || "").localeCompare(bExam?.name || "");
      });

      // ✅ Use latest semester's snapshot (most current roll)
      const latestResult = sortedSemesters[sortedSemesters.length - 1];

      // ---- Behavioral Aggregation ----
      let totalWorkdays = 0,
        totalPresent = 0;
      let totalMeetings = 0,
        totalAttended = 0;
      let totalFeeMonths = 0,
        totalPaid = 0;
      let totalDiscipline = 0;

      // ---- Subject Marks Map ----
      const subjectMarksMap = new Map<
        string,
        {
          subjectId: any;
          name: string;
          nameBn: string;
          code: string;
          totalMarks: number;
          semesterMarks: (number | null)[];
          presentCount: number;
        }
      >();

      for (let i = 0; i < sortedSemesters.length; i++) {
        const result = sortedSemesters[i];

        totalWorkdays += result.behavioralData.attendance.total || 0;
        totalPresent += result.behavioralData.attendance.present || 0;
        totalMeetings += result.behavioralData.meetings.total || 0;
        totalAttended += result.behavioralData.meetings.attended || 0;
        totalFeeMonths += result.behavioralData.fees.total || 0;
        totalPaid += result.behavioralData.fees.paid || 0;
        totalDiscipline += result.behavioralData.discipline.obtained || 0;

        for (const sub of result.subjectResults) {
          const sid = sub.subjectId.toString();
          if (!subjectMarksMap.has(sid)) {
            subjectMarksMap.set(sid, {
              subjectId: sub.subjectId,
              name: sub.name,
              nameBn: sub.nameBn,
              code: sub.code,
              totalMarks: sub.totalMarks,
              semesterMarks: [null, null, null, null],
              presentCount: 0,
            });
          }
          const entry = subjectMarksMap.get(sid)!;
          entry.semesterMarks[i] = sub.obtainedTotal;
          entry.presentCount++;
        }
      }

      // ---- Subject Averages ----
      const subjectResults: any[] = [];
      let totalObtained = 0,
        totalMax = 0,
        totalGPA = 0;
      let passedCount = 0,
        failedCount = 0;

      for (const [, subInfo] of subjectMarksMap) {
        const validMarks = subInfo.semesterMarks.filter(
          (m) => m !== null,
        ) as number[];
        if (validMarks.length === 0) continue;

        const avgMarks =
          validMarks.reduce((a, b) => a + b, 0) / validMarks.length;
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
          presentCount: subInfo.presentCount,
          averageMarks: Number(avgMarks.toFixed(2)),
          percentage,
          grade,
          gpa,
          isPassed,
        });

        totalObtained += avgMarks;
        totalMax += subInfo.totalMarks;
        totalGPA += gpa;
        if (isPassed) passedCount++;
        else failedCount++;
      }

      // ---- Summary ----
      const hasAnyFailed = failedCount > 0;
      const overallPercentage =
        totalMax > 0 ? Math.round((totalObtained / totalMax) * 100) : 0;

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
        studentSnapshot: latestResult.studentSnapshot, // ✅ latest roll
        semesterCount: sortedSemesters.length,
        semesters: sortedSemesters.map((r, idx) => {
          const exam = examMap.get(r.examId.toString());
          return {
            semesterNumber: idx + 1,
            resultId: r._id,
            examId: r.examId,
            examName: r.examSnapshot.name,
            examStartDate: exam?.startDate,
          };
        }),
        behavioral: {
          attendance: {
            totalWorkdays,
            totalPresent,
            totalAbsent: totalWorkdays - totalPresent,
          },
          meetings: { totalMeetings, totalAttended },
          fees: { totalFeeMonths, totalPaid },
          discipline: { totalObtained: totalDiscipline },
        },
        subjectResults,
        summary: {
          totalSubjects: subjectResults.length,
          passedSubjects: passedCount,
          failedSubjects: failedCount,
          totalObtained: Number(totalObtained.toFixed(2)),
          totalMax,
          overallPercentage,
          averageGPA: Number(averageGPA.toFixed(2)),
          finalGrade,
          isPassed: isOverallPassed,
        },
      });
    }

    // ---- Position Calculation ----
    const sortedForRank = [...aggregateResults].sort((a, b) => {
      if (a.summary.isPassed !== b.summary.isPassed) {
        return a.summary.isPassed ? -1 : 1; // passed students first
      }
      if (a.summary.averageGPA !== b.summary.averageGPA) {
        return b.summary.averageGPA - a.summary.averageGPA;
      }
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

    // Sort by roll for display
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

// ========== HEAD TEACHER MESSAGE GENERATOR ==========
const getHeadTeacherMessage = (isPassed: boolean, gpa: number): string => {
  if (!isPassed) {
    return "হতাশ হয়ো না। প্রতিটি ব্যর্থতা সফলতার পথ তৈরি করে। পরিশ্রম করে আবার চেষ্টা করো — ইনশাআল্লাহ সফল হবে।";
  }
  if (gpa >= 5.0) {
    return "অসাধারণ ফলাফল! তোমার এই ধারাবাহিকতা ও পরিশ্রম সত্যিই প্রশংসনীয়। এভাবেই এগিয়ে যাও — ভবিষ্যৎ তোমার জন্য অপেক্ষা করছে।";
  }
  if (gpa >= 4.0) {
    return "খুব ভালো করেছ! তুমি সঠিক পথেই আছো। আরও একটু চেষ্টা করলেই অসাধারণ উচ্চতায় পৌঁছাবে।";
  }
  if (gpa >= 3.5) {
    return "ভালো ফলাফল করেছ। নিয়মিত পড়াশোনা চালিয়ে যাও — সাফল্য তোমার হাতছানি দিচ্ছে।";
  }
  if (gpa >= 3.0) {
    return "মোটামুটি ভালো করেছ। আরও একটু মনোযোগ ও পরিশ্রম দিলে তোমার ফলাফল আরও উন্নত হবে।";
  }
  if (gpa >= 2.0) {
    return "তোমাকে আরও পরিশ্রম করতে হবে। হতাশ না হয়ে মন দিয়ে পড়াশোনা করো — সফলতা আসবেই।";
  }
  if (gpa >= 1.0) {
    return "আরও বেশি মনোযোগ ও নিয়মিত পড়াশোনা দরকার। নিজের ওপর বিশ্বাস রাখো এবং চেষ্টা চালিয়ে যাও।";
  }
  return "পরিশ্রমই সফলতার চাবিকাঠি। নিরাশ না হয়ে আরও গুরুত্বের সাথে পড়াশোনা শুরু করো।";
};

// ========== PUBLIC SEARCH (NO AUTH — minimal fields) ==========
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

    if (!result) {
      return next(
        createHttpError(
          404,
          "এই তথ্য অনুযায়ী কোনো ফলাফল পাওয়া যায়নি। শ্রেণি, রোল ও পরীক্ষা সঠিকভাবে যাচাই করুন।",
        ),
      );
    }

    // ✅ Head teacher's message
    const headTeacherMessage = getHeadTeacherMessage(
      result.summary.isPassed,
      result.summary.averageGPA,
    );

    // ✅ Return ONLY essential public fields (no studentId, no behavioral data, no internal IDs)
    res.status(200).json({
      success: true,
      data: {
        studentSnapshot: {
          studentName: result.studentSnapshot.studentName,
          className: result.studentSnapshot.className,
          classRoll: result.studentSnapshot.classRoll,
        },
        examSnapshot: {
          name: result.examSnapshot.name,
        },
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
    console.error("Public search error:", error);
    return next(createHttpError(500, "ফলাফল আনতে ব্যর্থ হয়েছে"));
  }
};

export { searchStudent, createResult };
