import { Router } from "express";
import auth from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { USER_ROLE } from "../../types";
import { bookingsController } from "./bookings.controller";
import { bookingsValidator } from "./bookings.validator";

const router = Router();

router.post(
  "/",
  validate(bookingsValidator.bookingTicketValidation),
  auth(USER_ROLE.attendee, USER_ROLE.organizer),
  bookingsController.bookEvent,
);

router.get(
  "/",
  auth(USER_ROLE.attendee, USER_ROLE.organizer),
  bookingsController.viewEvent,
);

router.patch(
  "/:id/cancel",
  validate(bookingsValidator.bookingIDValidation),
  auth(USER_ROLE.attendee, USER_ROLE.organizer),
  bookingsController.cancelBooking,
);

export const bookingsRoute = router;
