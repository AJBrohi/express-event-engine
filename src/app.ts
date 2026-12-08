import express, {
  type Application,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { AppError } from "./errors/AppError";
import { appError } from "./middleware/errorHandler";

const app: Application = express();

app.use(express.json());

app.get("/", (req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: "This is root route",
    author: "AJ",
  });
});

// // Temporary routes for testing Step 3
// app.get(
//   "/test/not-found",
//   (req: Request, res: Response, next: NextFunction) => {
//     next(new AppError(404, "Test resource not found"));
//   },
// );

// app.get("/test/error", () => {
//   throw new Error("Unexpected test error");
// });

// Unknown route handler
app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

// app.use(globalErrorHandler);
app.use(appError);

export default app;
