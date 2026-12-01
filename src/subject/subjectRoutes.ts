import express from "express";
import {
  createSubject,
  deleteSubject,
  getAllSubjects,
  updateSubject,
  getAllClassSubjects,
  assignSubjectsToClass,
  deleteClassSubjects,
  getClassSubjectsForResult,
  getPublicClassSubjects,
} from "./subjectControler";
import { verifyToken } from "./../middlewares/verifyToken";

const subjectRouter = express.Router();

// ==================== PUBLIC ROUTES ====================
// পাবলিক ওয়েবসাইটের জন্য (কোনো টোকেন লাগবে না)
subjectRouter.get(
  "/public/class/:classId/subjects/:academicYear",
  getPublicClassSubjects,
);

// ==================== SUBJECT MASTER ROUTES (Dashboard) ====================
subjectRouter.get("/all-subjects", verifyToken, getAllSubjects);
subjectRouter.post("/create", verifyToken, createSubject);
subjectRouter.put("/update/:id", verifyToken, updateSubject);
subjectRouter.delete("/delete/:id", verifyToken, deleteSubject);

// ==================== CLASS SUBJECT ROUTES (Dashboard) ====================
subjectRouter.get("/classes/all", verifyToken, getAllClassSubjects);
subjectRouter.post("/classes/assign", verifyToken, assignSubjectsToClass);
subjectRouter.get(
  "/class/:classId/subjects/:academicYear",
  verifyToken,
  getClassSubjectsForResult,
);
subjectRouter.delete("/classes/:id", verifyToken, deleteClassSubjects);

export default subjectRouter;
