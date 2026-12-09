import type { NextFunction, Request, Response } from "express";
import { authService } from "./auth.service";

const signUp = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await authService.signUpUserIntoDB(req.body);

    res.status(201).json({
      success: true,
      message: "User registered successfully",
      data: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
};

export const authController = { signUp };
