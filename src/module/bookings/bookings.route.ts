import { Router } from "express";
import auth from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { USER_ROLE } from "../../types";
import { bookingsController } from "./bookings.controller";
import { bookingsValidator } from "./bookings.validator";

const router = Router();

router.post(
  "/",
  auth(USER_ROLE.attendee, USER_ROLE.organizer),
  validate(bookingsValidator.bookingTicketValidation),
  bookingsController.bookEvent,
);

router.get(
  "/",
  auth(USER_ROLE.attendee, USER_ROLE.organizer),
  bookingsController.viewEvent,
);

router.patch(
  "/:id/cancel",
  auth(USER_ROLE.attendee, USER_ROLE.organizer),
  validate(bookingsValidator.bookingIDValidation),
  bookingsController.cancelBooking,
);

export const bookingsRoute = router;
