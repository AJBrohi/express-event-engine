import type { NextFunction, Request, Response } from "express";
import { trackEvent } from "../../utils/analytics";
import { AppError } from "../../utils/AppError";
import { bookingsService } from "./bookings.service";

const bookEvent = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Missing or invalid token");
    }

    const result = await bookingsService.bookingEventFromDB(
      req.body,
      req.user.id,
    );

    // Track event booking
    await trackEvent("event_booked", {
      userId: req.user.id,
      eventId: req.body.event_id,
      tickets: req.body.number_of_tickets,
    });

    res.status(201).json({
      success: true,
      message: "Tickets booked successfully",
      data: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
};

const viewEvent = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Missing or invalid token");
    }

    const result = await bookingsService.viewBookingFromDB(req.user.id);

    res.status(200).json({
      success: true,
      message: "Bookings retrieved successfully",
      data: result.rows,
    });
  } catch (error) {
    next(error);
  }
};

const cancelBooking = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Missing or invalid token");
    } else if (!req.params.id) {
      throw new AppError(400, "invalid id");
    }

    const result = await bookingsService.cancelBookingFromDB(
      req.user.id,
      Number(req.params.id),
    );

    // Track booking cancellation
    await trackEvent("booking_cancelled", {
      userId: req.user.id,
      bookingId: Number(req.params.id),
    });

    res.status(200).json({
      success: true,
      message: "Booking cancelled successfully",
      data: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
};

export const bookingsController = { bookEvent, viewEvent, cancelBooking };
