import { z } from "zod";

const eventValidation = z.object({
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

export const eventValidator = { eventValidation };
