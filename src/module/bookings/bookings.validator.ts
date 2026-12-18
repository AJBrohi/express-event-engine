import { z } from "zod";

const bookingTicketValidation = z.object({
  body: z.object({
    event_id: z.number().int().positive(),
    tickets_booked: z.number().int().positive(),
  }),
});

export const bookingsValidator = { bookingTicketValidation };
