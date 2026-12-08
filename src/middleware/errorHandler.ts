import type { NextFunction, Request, Response } from "express";
import { AppError } from "../errors/AppError";

export const appError = (
  err: unknown,
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  void req;
  void next;

  if (err instanceof AppError) {
    const body: {
      success: false;
      message: string;
      errors?: { field: string; message: string }[];
    } = {
      success: false,
      message: err.message,
    };

    if (err.errors) {
      body.errors = err.errors;
    }

    res.status(err.statusCode).json(body);
    return;
  }

  if (err instanceof SyntaxError) {
    const errorWithStatus = err as SyntaxError & { status?: number };

    if (errorWithStatus.status !== 400) {
      console.error(err);
      res.status(500).json({
        success: false,
        message: "Internal Server Error",
      });
      return;
    }

    res.status(400).json({
      success: false,
      message: "Invalid JSON",
    });
    return;
  }

  // Log unexpected failures on the server, but never expose them to clients
  console.error(err);

  res.status(500).json({
    success: false,
    message: "Internal Server Error",
  });
};
