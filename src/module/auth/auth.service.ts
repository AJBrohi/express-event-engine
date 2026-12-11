import { compareSync, hash } from "bcrypt-ts";
import jwt, { type SignOptions } from "jsonwebtoken";
import config from "../../config";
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

const loginIntoDB = async (payload: { email: string; password: string }) => {
  const { email, password } = payload;

  const user = await authRepository.findUserQuery(email);

  if (user.rowCount === 0) {
    throw new AppError(401, "Invalid email or password");
  }

  const matchPassword = await compareSync(password, user.rows[0].password);

  if (!matchPassword) {
    throw new AppError(401, "Invalid email or password");
  }

  const JwtPayload = {
    id: user.rows[0].id,
    role: user.rows[0].role,
  };

  const options: SignOptions = {
    expiresIn: (config.jwt_expires_in ?? "1d") as NonNullable<
      SignOptions["expiresIn"]
    >,
  };

  const token = jwt.sign(JwtPayload, config.jwt_secret, options);

  delete user.rows[0].password;
  return { token, user: user.rows[0] };
};

export const authService = { signUpUserIntoDB, loginIntoDB };
