import { hash } from "bcrypt-ts";
import { AppError } from "../../utils/AppError";
import type { IUser } from "./auth.interface";
import { authRepository } from "./auth.repository";

const signUpUserIntoDB = async (payload: IUser) => {
  try {
    const { name, email, password, role } = payload;
    const hashPass = await hash(password, 10);
    return await authRepository.signUpQueries(name, email, hashPass, role);
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505"
    ) {
      throw new AppError(409, "Email already registered");
    }

    throw error;
  }
};

export const authService = { signUpUserIntoDB };
