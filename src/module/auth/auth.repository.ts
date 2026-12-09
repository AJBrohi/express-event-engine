import { pool } from "../../db";

const signUpQueries = async (
  name: string,
  email: string,
  hashPass: string,
  role?: string,
) => {
  const result = await pool.query(
    `
    INSERT INTO users (name, email, password, role)
    VALUES ($1, $2, $3, COALESCE($4, 'attendee'))
    RETURNING *
    `,
    [name, email, hashPass, role],
  );
  delete result.rows[0].password;
  return result;
};

export const authRepository = { signUpQueries };
