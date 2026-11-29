import mongoose from "mongoose";
import { StudentPayment } from "./studentPaymentType";

const studentPaymentSchema = new mongoose.Schema<StudentPayment>(
  {
    studentID: {
      type: String,
      required: true,
      index: true, // Index for fast searching by Student ID
    },
    className: { type: String, required: true },
    session: { type: String, required: true },
    type: {
      type: String,
      enum: ["Admission", "Monthly", "Exam", "Other"],
      required: true,
    },
    amount: { type: Number, required: true },
    description: { type: [String], default: [] },
    paidAt: { type: Date, default: Date.now },
    paidBy: { type: String, required: true },
  },
  { timestamps: true },
);

// Export default and named export
const StudentPaymentModel = mongoose.model<StudentPayment>(
  "StudentsPayment",
  studentPaymentSchema,
  "studentsPayment",
);

export default StudentPaymentModel;
export { StudentPaymentModel };
