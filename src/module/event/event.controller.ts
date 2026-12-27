import type { NextFunction, Request, Response } from "express";
import { trackEvent } from "../../utils/analytics";
import { AppError } from "../../utils/AppError";
import { eventService } from "./event.service";

const createEvent = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Missing or invalid token");
    }

    const result = await eventService.createEventIntoDB(req.body, req.user.id);

    // Track event creation
    await trackEvent("event_created", {
      userId: req.user.id,
      eventName: req.body.name,
      eventDate: req.body.date,
    });

    res.status(201).json({
      success: true,
      message: "Event created successfully",
      data: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
};

const getEvent = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const search =
      typeof req.query.search === "string" ? req.query.search : undefined;
    const result = await eventService.getEventFromDB(search);

    res.status(200).json({
      success: true,
      message: "Events retrieved successfully",
      data: result.rows,
    });
  } catch (error) {
    next(error);
  }
};

const getEventByID = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    if (!req.params.id) {
      throw new AppError(400, "invalid id");
    }

    const result = await eventService.getEventByIDFromDB(Number(req.params.id));

    if (result.rows.length === 0) {
      throw new AppError(404, "Event not found");
    }

    res.status(200).json({
      success: true,
      message: "Event retrieved successfully",
      data: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
};

const updateEventByID = async (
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

    const result = await eventService.updateEventByIDFromDB(
      req.body,
      Number(req.params.id),
      req.user.id,
    );

    res.status(200).json({
      success: true,
      message: "Event updated successfully",
      data: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
};

const deleteEventByID = async (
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

    await eventService.deleteEventByIDFromDB(
      Number(req.params.id),
      req.user.id,
    );

    // Track event deletion
    await trackEvent("event_deleted", {
      userId: req.user.id,
      eventId: Number(req.params.id),
    });

    res.status(200).json({
      success: true,
      message: "Event deleted successfully",
      data: null,
    });
  } catch (error) {
    next(error);
  }
};

export const eventController = {
  createEvent,
  getEvent,
  getEventByID,
  updateEventByID,
  deleteEventByID,
};
