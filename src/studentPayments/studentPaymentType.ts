import { Document } from "mongoose";

export interface StudentPayment extends Document {
  studentID: string; // The unique SN-xxx ID
  className: string;
  session: string;
  type: "Admission" | "Monthly" | "Exam" | "Other";
  amount: number;
  description: string[]; // Array of strings as per your DB
  paidAt: Date;
  paidBy: string; // Admin email
  createdAt?: Date;
  updatedAt?: Date;
}
