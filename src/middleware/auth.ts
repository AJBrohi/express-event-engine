import type { NextFunction, Request, Response } from "express";
import jwt, { JsonWebTokenError } from "jsonwebtoken";
import config from "../config";
import { authRepository } from "../module/auth/auth.repository";
import type { AuthenticatedUser, Role } from "../types";
import { AppError } from "../utils/AppError";

const isRole = (value: unknown): value is Role =>
  value === "attendee" || value === "organizer";
// Function that returns a middleware
const auth = (...roles: Role[]) => {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const authorization = req.headers.authorization?.trim();

      const token = authorization
        ? (/^Bearer\s+(\S+)$/i.exec(authorization)?.[1] ??
          (!/\s/.test(authorization) ? authorization : undefined))
        : undefined;

      if (!token) {
        throw new AppError(401, "Missing or invalid token");
      }

      const decoded = jwt.verify(token, config.jwt_secret, {
        algorithms: ["HS256"],
      });

      if (
        typeof decoded === "string" ||
        typeof decoded.id !== "number" ||
        !Number.isInteger(decoded.id) ||
        decoded.id < 1 ||
        !isRole(decoded.role)
      ) {
        throw new AppError(401, "Missing or invalid token");
      }

      const user = await authRepository.findUserByID(decoded.id);

      const dbUser = user.rows[0];
      if (!dbUser) {
        throw new AppError(401, "user not found");
      }
      // Wrong role = 403
      if (roles.length > 0 && !roles.includes(dbUser.role)) {
        throw new AppError(403, "Forbidden");
      }

      const authenticatedUser: AuthenticatedUser = {
        id: dbUser.id,
        role: dbUser.role,
      };

      req.user = authenticatedUser;
      next();
    } catch (error) {
      if (error instanceof JsonWebTokenError) {
        next(new AppError(401, "Missing or invalid token"));
        return;
      }

      next(error);
    }
  };
};

export default auth;
