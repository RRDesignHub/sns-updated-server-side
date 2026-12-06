import { NextFunction, Request, Response } from "express";
import createHttpError from "http-errors";
import { ClassSubject, SubjectMaster } from "./subjectModel";

// ============================================================================
// 📚 ১. Subject Master Controllers (মূল তালিকা)
// ============================================================================

const getAllSubjects = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { status, search } = req.query;
    let filter: any = {};
    if (status) filter.status = status;

    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: "i" } },
        { nameBn: { $regex: search, $options: "i" } },
        { code: { $regex: search, $options: "i" } },
      ];
    }

    const subjects = await SubjectMaster.find(filter).sort({ name: 1 });
    res.status(200).json({ success: true, data: subjects });
  } catch (error: any) {
    return next(createHttpError(500, error.message));
  }
};

const createSubject = async (req: Request, res: Response) => {
  try {
    const { name, nameBn, code, totalMarks } = req.body;

    const existingSubject = await SubjectMaster.findOne({ code });
    if (existingSubject) {
      return res.status(400).json({
        success: false,
        message: "এই কোডের একটি বিষয় ইতিমধ্যে রয়েছে",
      });
    }

    const subject = new SubjectMaster({
      name,
      nameBn,
      code: code.toUpperCase(),
      totalMarks,
    });
    await subject.save();

    res.status(201).json({
      success: true,
      message: "বিষয়টি সফলভাবে তৈরি করা হয়েছে",
      data: subject,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const updateSubject = async (req: Request, res: Response) => {
  try {
    const { code } = req.body;

    // কোড চেঞ্জ করলে ডুপ্লিকেট চেক করা
    if (code) {
      const existing = await SubjectMaster.findOne({ code: code });
      // If a subject with this code exists, AND it's not the one we are updating
      if (existing && existing._id.toString() !== req.params.id) {
        return res.status(400).json({
          success: false,
          message: "এই কোডটি অন্য একটি বিষয়ে ব্যবহৃত হচ্ছে",
        });
      }
    }

    const subject = await SubjectMaster.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true },
    );
    if (!subject)
      return res
        .status(404)
        .json({ success: false, message: "বিষয়টি পাওয়া যায়নি" });

    res.status(200).json({
      success: true,
      message: "বিষয়টি হালনাগাদ করা হয়েছে",
      data: subject,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const deleteSubject = async (req: Request, res: Response) => {
  try {
    // কোনো ক্লাসে বিষয়টি ব্যবহৃত হচ্ছে কি না চেক করা
    const isUsed = await ClassSubject.findOne({
      "subjects.subjectId": req.params.id,
    });
    if (isUsed) {
      return res.status(400).json({
        success: false,
        message: "এই বিষয়টি একটি শ্রেণিতে ব্যবহৃত হচ্ছে, তাই মুছা যাচ্ছে না",
      });
    }

    const subject = await SubjectMaster.findByIdAndDelete(req.params.id);
    if (!subject)
      return res
        .status(404)
        .json({ success: false, message: "বিষয়টি পাওয়া যায়নি" });

    res
      .status(200)
      .json({ success: true, message: "বিষয়টি মুছে ফেলা হয়েছে" });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ============================================================================
// 🏫 ২. Class Subject Controllers (শ্রেণিভিত্তিক কনফিগারেশন)
// ============================================================================

const getAllClassSubjects = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const classConfigs = await ClassSubject.find()
      .populate("subjects.subjectId")
      .sort({ className: 1 })
      .lean();

    res.status(200).json({ success: true, data: classConfigs });
  } catch (error: any) {
    return next(createHttpError(500, "ক্লাসের বিষয় তথ্য আনতে সমস্যা হয়েছে"));
  }
};

const assignSubjectsToClass = async (req: Request, res: Response) => {
  try {
    const { classId, className, section, academicYear, subjects, group } =
      req.body;

    if (!classId || !className || !section || !academicYear || !subjects) {
      return res
        .status(400)
        .json({ success: false, message: "সকল প্রয়োজনীয় তথ্য দিন" });
    }

    // ✅ ৯ম-১০ম এর জন্য গ্রুপ বাধ্যতামূলক
    if (["9", "10"].includes(classId) && !group) {
      return res.status(400).json({
        success: false,
        message: "৯ম ও ১০ম শ্রেণির জন্য গ্রুপ নির্বাচন করা আবশ্যক",
      });
    }

    // ✅ ভ্যালিডেশন: প্রতিটি সাবজেক্টের নম্বর যোগফল মোট নম্বরের সমান কি না?
    for (const item of subjects) {
      const masterSub = await SubjectMaster.findById(item.subjectId);
      if (!masterSub) {
        return res.status(400).json({
          success: false,
          message: `বিষয়টি পাওয়া যায়নি: ${item.subjectId}`,
        });
      }

      const dist = item.markDistribution;
      if (!dist) {
        return res.status(400).json({
          success: false,
          message: `${masterSub.nameBn} এর জন্য নম্বর বিভাজন দেওয়া হয়নি`,
        });
      }

      const sum =
        (dist.written || 0) +
        (dist.mcq || 0) +
        (dist.practical || 0) +
        (dist.behavioral || 0);
      if (sum !== masterSub.totalMarks) {
        return res.status(400).json({
          success: false,
          message: `${masterSub.nameBn} এর নম্বরের যোগফল (${sum}) এবং মোট নম্বর (${masterSub.totalMarks}) মিলছে না!`,
        });
      }
    }

    const filter = { classId, academicYear, group: group || null };
    let classConfig = await ClassSubject.findOne(filter);

    if (classConfig) {
      // আপডেট
      classConfig.className = className;
      classConfig.section = section;
      classConfig.subjects = subjects;
      classConfig.updatedAt = new Date();
      await classConfig.save();
      res.status(200).json({
        success: true,
        message: "ক্লাসের বিষয় হালনাগাদ করা হয়েছে",
        data: classConfig,
      });
    } else {
      // নতুন তৈরি
      classConfig = new ClassSubject({
        classId,
        className,
        section,
        academicYear,
        group: group || null,
        subjects,
      });
      await classConfig.save();
      res.status(201).json({
        success: true,
        message: "ক্লাসের বিষয় নির্ধারণ করা হয়েছে",
        data: classConfig,
      });
    }
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const deleteClassSubjects = async (req: Request, res: Response) => {
  try {
    const classConfig = await ClassSubject.findByIdAndDelete(req.params.id);
    if (!classConfig)
      return res
        .status(404)
        .json({ success: false, message: "কনফিগারেশনটি পাওয়া যায়নি" });

    res.status(200).json({
      success: true,
      message: "ক্লাসের বিষয় কনফিগারেশন মুছে ফেলা হয়েছে",
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ============================================================================
// 🎯 ৩. রেজাল্ট এবং পাবলিক ভিউ কন্ট্রোলার
// ============================================================================

export const getClassSubjectsForResult = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { classId, academicYear } = req.params;
    const { group } = req.query;

    const filter = {
      $or: [
        { classId: classId }, // যদি classId "Arts-9" হয়
        { className: classId }, // যদি classId "9" হয় (যা ক্লায়েন্ট থেকে আসছে)
      ],
      academicYear,
      group: group || null,
    };
    const classConfig =
      await ClassSubject.findOne(filter).populate("subjects.subjectId");

    if (!classConfig) {
      return next(
        createHttpError(404, "এই ক্লাসের জন্য কোন বিষয় নির্ধারণ করা হয়নি"),
      );
    }

    const subjects = classConfig.subjects
      .filter((item: any) => item.isActive)
      .map((item: any) => {
        const subject = item.subjectId;
        return {
          _id: subject._id,
          name: subject.name,
          nameBn: subject.nameBn,
          code: subject.code,
          totalMarks: subject.totalMarks,
          // ✅ সরাসরি ক্লাস কনফিগ থেকে ডিস্ট্রিবিউশন যাচ্ছে
          markDistribution: item.markDistribution,
        };
      });

    res.status(200).json({ success: true, data: subjects });
  } catch (error: any) {
    return next(createHttpError(500, error.message));
  }
};

export const getPublicClassSubjects = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { classId, academicYear } = req.params;
    const { group } = req.query;

    const filter = {
      $or: [
        { classId: classId }, // যদি classId "Arts-9" হয়
        { className: classId }, // যদি classId "9" হয় (যা ক্লায়েন্ট থেকে আসছে)
      ],
      academicYear,
      group: group || null,
    };
    const classConfig =
      await ClassSubject.findOne(filter).populate("subjects.subjectId");

    if (!classConfig) {
      return res
        .status(200)
        .json({ success: true, message: "কোন তথ্য পাওয়া যায়নি", data: [] });
    }

    const publicSubjects = classConfig.subjects
      .filter((item: any) => item.isActive)
      .map((item: any) => {
        const subject = item.subjectId;
        return {
          name: subject.name,
          nameBn: subject.nameBn,
          totalMarks: subject.totalMarks,
          marksBreakdown: item.markDistribution,
        };
      });

    res.status(200).json({ success: true, data: publicSubjects });
  } catch (error: any) {
    return next(createHttpError(500, "বিষয়ের তথ্য আনতে সমস্যা হয়েছে"));
  }
};

export {
  getAllSubjects,
  createSubject,
  updateSubject,
  deleteSubject,
  getAllClassSubjects,
  assignSubjectsToClass,
  deleteClassSubjects,
};
