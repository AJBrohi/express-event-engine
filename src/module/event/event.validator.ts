import { z } from "zod";

const eventCreateValidation = z.object({
  body: z.object({
    title: z.string().nonempty(),
    description: z.string().nonempty(),
    category: z.string().nonempty(),
    date: z.iso.datetime(),
    location: z.string().nonempty(),
    total_seats: z.number().int().positive(),
    price: z.number().nonnegative(),
  }),
});

const eventIDValidation = z.object({
  params: z.object({
    id: z.coerce.number().int().positive(),
  }),
});

const eventListValidation = z.object({
  query: z.object({
    search: z.string().optional(),
  }),
});

const eventEditValidation = z.object({
  body: z.object({
    title: z.string().nonempty(),
    description: z.string().nonempty(),
    category: z.string().nonempty(),
    date: z.iso.datetime(),
    location: z.string().nonempty(),
    total_seats: z.number().int().positive(),
    price: z.number().nonnegative(),
  }).partial().refine((body) => Object.keys(body).length > 0),
});

export const eventValidator = {
  eventCreateValidation,
  eventIDValidation,
  eventListValidation,
  eventEditValidation,
};
