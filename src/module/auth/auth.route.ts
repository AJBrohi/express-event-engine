import { Router } from "express";
import { validate } from "../../middleware/validate";
import { authController } from "./auth.controller";
import { authValidator } from "./auth.validator";

const router = Router();

router.post(
  "/signup",
  validate(authValidator.signUpValidation),
  authController.signUp,
);

export const authRoute = router;
