import type { NextFunction, Request, Response } from "express";
import { trackEvent } from "../../utils/analytics";
import { authService } from "./auth.service";

const signUp = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await authService.signUpUserIntoDB(req.body);

    // Track user signup event
    await trackEvent("user_signup", {
      email: req.body.email,
      timestamp: new Date().toISOString(),
    });

    res.status(201).json({
      success: true,
      message: "User registered successfully",
      data: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
};

const login = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await authService.loginIntoDB(req.body);

    // Track user login event
    await trackEvent("user_login", {
      email: req.body.email,
      timestamp: new Date().toISOString(),
    });

    res.status(200).json({
      success: true,
      message: "Login successful",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const authController = { signUp, login };
