import { Router } from "express";
import auth from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { USER_ROLE } from "../../types";
import { eventController } from "./event.controller";
import { eventValidator } from "./event.validator";

const router = Router();

router.post(
  "/",
  auth(USER_ROLE.organizer),
  validate(eventValidator.eventCreateValidation),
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
  auth(),
  validate(eventValidator.eventIDValidation),
  validate(eventValidator.eventEditValidation),
  eventController.updateEventByID,
);

router.delete(
  "/:id",
  auth(),
  validate(eventValidator.eventIDValidation),
  eventController.deleteEventByID,
);

export const eventRoute = router;
