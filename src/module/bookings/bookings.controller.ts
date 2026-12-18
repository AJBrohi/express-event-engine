import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../utils/AppError";
import { bookingsService } from "./bookings.service";

const bookEvent = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Missing or invalid token");
    }

    const result = await bookingsService.bookingEventFromDB(req.body, req.user.id);

    res.status(201).json({
      success: true,
      message: "Tickets booked successfully",
      data: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
};

export const bookingsController = { bookEvent };
