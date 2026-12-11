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

router.post(
  "/login",
  validate(authValidator.loginValidation),
  authController.login,
);

export const authRoute = router;
