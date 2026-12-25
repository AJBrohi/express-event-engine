import { Router } from "express";
import auth from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { USER_ROLE } from "../../types";
import { eventController } from "./event.controller";
import { eventValidator } from "./event.validator";

const router = Router();

router.post(
  "/",
  validate(eventValidator.eventCreateValidation),
  auth(USER_ROLE.organizer),
  eventController.createEvent,
);

router.get(
  "/",
  validate(eventValidator.eventListValidation),
  eventController.getEvent,
);

router.get(
  "/:id",
  validate(eventValidator.eventIDValidation),
  eventController.getEventByID,
);

router.patch(
  "/:id",
  validate(eventValidator.eventIDValidation),
  validate(eventValidator.eventEditValidation),
  auth(USER_ROLE.organizer),
  eventController.updateEventByID,
);

router.delete(
  "/:id",
  validate(eventValidator.eventIDValidation),
  auth(USER_ROLE.organizer),
  eventController.deleteEventByID,
);

export const eventRoute = router;
