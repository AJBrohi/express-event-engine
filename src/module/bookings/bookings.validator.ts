import { z } from "zod";

const PG_INT_MAX = 2147483647;

const bookingTicketValidation = z.object({
  body: z.object({
    event_id: z.number().int().positive().max(PG_INT_MAX),
    tickets_booked: z.number().int().positive().max(PG_INT_MAX),
  }),
});

const bookingIDValidation = z.object({
  params: z.object({
    id: z.coerce.number().int().positive().max(PG_INT_MAX),
  }),
});

export const bookingsValidator = {
  bookingTicketValidation,
  bookingIDValidation,
};
