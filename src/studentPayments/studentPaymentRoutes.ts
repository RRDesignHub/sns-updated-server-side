import express from "express";
import { verifyToken } from "../middlewares/verifyToken";
import { getAdmissionSlips } from "./studentPaymentControler";
const studentPaymentRouter = express.Router();
// GET: /api/payments/admission-slips?date=2026-11-30&className=Play
studentPaymentRouter.get("/admission-slips", verifyToken, getAdmissionSlips);
export default studentPaymentRouter;
