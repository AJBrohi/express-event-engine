import express, {
  type Application,
  type Request,
  type Response,
} from "express";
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

// Unknown route handler
app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

app.use(appError);

export default app;
