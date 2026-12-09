import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";
import { AppError } from "../utils/AppError";

export const validate = (schema: ZodType) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await schema.safeParseAsync({
        body: req.body,
        query: req.query,
        params: req.params,
      });

      if (!result.success) {
        const errors = result.error.issues.map((issue) => ({
          field: issue.path
            .filter(
              (part) =>
                part !== "body" && part !== "query" && part !== "params",
            )
            .join("."),
          message: issue.message,
        }));

        next(new AppError(400, "Validation Error", errors));
        return;
      }

      if (
        typeof result.data === "object" &&
        result.data !== null &&
        "body" in result.data
      ) {
        req.body = result.data.body;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};
