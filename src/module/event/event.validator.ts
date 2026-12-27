import { z } from "zod";

const PG_INT_MAX = 2147483647;

const eventFields = z.object({
  title: z.string().nonempty().max(255),
  description: z.string().nonempty(),
  category: z.string().nonempty().max(255),
  date: z.iso.datetime(),
  location: z.string().nonempty().max(255),
  total_seats: z.number().int().positive().max(PG_INT_MAX),
  price: z.number().nonnegative().max(99999999.99),
});

const eventCreateValidation = z.object({ body: eventFields });

const eventIDValidation = z.object({
  params: z.object({
    id: z.coerce.number().int().positive().max(PG_INT_MAX),
  }),
});

const eventListValidation = z.object({
  query: z.object({
    search: z.string().optional(),
  }),
});

const eventEditValidation = z.object({
  body: eventFields.partial().refine((body) => Object.keys(body).length > 0, {
    message: "At least one field is required",
  }),
});

export const eventValidator = {
  eventCreateValidation,
  eventIDValidation,
  eventListValidation,
  eventEditValidation,
};
