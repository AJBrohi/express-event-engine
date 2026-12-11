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

const findUserQuery = async (email: string) => {
  const result = await pool.query(
    `
    SELECT id, name, email, password, role FROM users WHERE email=$1
    `,
    [email],
  );

  return result;
};

const findUserByID = async (id: number) => {
  const result = await pool.query(
    `
    SELECT * FROM users WHERE id=$1
    `,
    [id],
  );

  return result;
};

export const authRepository = { signUpQueries, findUserQuery, findUserByID };
