import { NextFunction, Request, Response } from "express";
import createHttpError from "http-errors";
import StudentPaymentModel from "./studentPaymentModel";
import studentModel from "../student/studentModel";

// ==========================================
// GET ADMISSION SLIPS (Filtered by Date & Class)
// ==========================================
export const getAdmissionSlips = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { date, className } = req.query;

    // 1. Build the query for the Payment collection
    const paymentQuery: any = {
      type: "Admission", // Only fetch Admission fees
    };

    // Filter by Class (if provided)
    if (className && className !== "all") {
      paymentQuery.className = className;
    }

    // Filter by Date (if provided)
    if (date) {
      // Create a date object for the start of the day in local time (GMT+6 for BD)
      // By appending T00:00:00+06:00, MongoDB knows exactly which 24-hour window to search
      const startOfDay = new Date(`${date}T00:00:00.000+06:00`);
      const endOfDay = new Date(`${date}T23:59:59.999+06:00`);

      paymentQuery.paidAt = {
        $gte: startOfDay,
        $lte: endOfDay,
      };
    }

    // 2. Fetch matching payments
    const payments = await StudentPaymentModel.find(paymentQuery)
      .sort({ paidAt: -1 }) // Newest first
      .lean();

    if (!payments.length) {
      return res.status(200).json({ success: true, data: [] });
    }

    // 3. Extract all studentIDs from the payments
    const studentIDs = payments.map((p) => p.studentID);

    // 4. Fetch the corresponding students
    const students = await studentModel
      .find({ studentID: { $in: studentIDs } })
      .lean();

    // 5. Create a Map for fast lookup (O(1) complexity)
    const studentMap = new Map();
    students.forEach((student) => {
      studentMap.set(student.studentID, student);
    });

    // 6. Merge Payment Data with Student Data
    const mergedData = payments.map((payment) => {
      const student = studentMap.get(payment.studentID);

      return {
        // Payment details
        paymentId: payment._id,
        amount: payment.amount,
        paidAt: payment.paidAt,
        paidBy: payment.paidBy,
        description: payment.description,

        // Student details (Fallbacks provided in case a student was deleted)
        studentID: payment.studentID,
        studentName: student?.studentName || "তথ্য পাওয়া যায়নি",
        className: payment.className, // From payment record (safe)
        session: payment.session,
        classRoll: student?.classRoll || "N/A",
        dateOfBirth: student?.dateOfBirth || "",
        fatherName: student?.fatherName || "N/A",
        motherName: student?.motherName || "N/A",
        mobileNo: student?.mobileNo || "N/A",
        image: student?.image || "",
      };
    });

    // 7. Send the response
    res.status(200).json({
      success: true,
      count: mergedData.length,
      data: mergedData,
    });
  } catch (err: any) {
    console.error("Get Admission Slips Error:", err);
    return next(createHttpError(500, "ভর্তি স্লিপ ডাটা আনতে সমস্যা হয়েছে।"));
  }
};
