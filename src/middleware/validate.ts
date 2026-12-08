import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";
import { AppError } from "../errors/AppError";

type ValidationSource = "body" | "query" | "params";

export const validate =
  (schema: ZodType, source: ValidationSource = "body") =>
  (req: Request, res: Response, next: NextFunction): void => {
    void res;

    const result = schema.safeParse(req[source]);

    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        field: issue.path.length > 0 ? issue.path.join(".") : source,
        message: issue.message,
      }));

      next(new AppError(400, "Validation Error", errors));
      return;
    }

    if (source === "body") {
      req.body = result.data;
    } else if (source === "params") {
      req.params = result.data as Request["params"];
    } else {
      Object.assign(req.query, result.data);
    }

    next();
  };
