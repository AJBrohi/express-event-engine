import express, {
  type Application,
  type Request,
  type Response,
} from "express";
import { appError } from "./middleware/errorHandler";
import { authRoute } from "./module/auth/auth.route";
import { bookingsRoute } from "./module/bookings/bookings.route";
import { eventRoute } from "./module/event/event.route";

const app: Application = express();

app.use(express.json());

app.get("/", (req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: "This is root route",
    author: "AJ",
  });
});

app.use("/api/v1/auth", authRoute);

app.use("/api/v1/events", eventRoute);

app.use("/api/v1/bookings", bookingsRoute);

// Unknown route handler
app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

app.use(appError);

export default app;
