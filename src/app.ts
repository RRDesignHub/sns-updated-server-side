import express, { Request, Response } from "express";
import cors from "cors";
import morgan from "morgan";
import globalErrorHandler from "./middlewares/globalErrorHandaler";
import userRouter from "./user/userRoutes";
import studentRouter from "./student/studentRoutes";
import subjectRouter from "./subject/subjectRoutes";
import examRouter from "./exam/examRoutes";
import resultRouter from "./result/resultRoutes";
import studentPaymentRouter from "./studentPayments/studentPaymentRoutes";

const app = express();
// Body parser middleware
app.use(morgan("dev"));
app.use(
  cors({
    origin: [
      "https://sn-school-dashboard.netlify.app",
      "http://localhost:5174",
    ],
  }),
);
app.use(express.json());

// root get api
app.get("/", (req: Request, res: Response) => {
  res.json({
    message: "SNS Server is running...",
  });
});

// API Routes
app.use("/api/users", userRouter);
app.use("/api/students", studentRouter);
app.use("/api/subjects", subjectRouter);
app.use("/api/payments", studentPaymentRouter);
app.use("/api/exams", examRouter);

app.use("/api/result", resultRouter);
// Global error handler (should be last)
app.use(globalErrorHandler);

export default app;
