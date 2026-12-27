import { z } from "zod";

const signUpValidation = z.object({
  body: z.object({
    name: z.string().nonempty().max(255),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(255)
      .email("Please provide a valid email address"),
    password: z.string().nonempty(),
    role: z.enum(["attendee", "organizer"]).default("attendee"),
  }),
});

const loginValidation = z.object({
  body: z.object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Please provide a valid email address"),
    password: z.string().nonempty(),
  }),
});

export const authValidator = { signUpValidation, loginValidation };
