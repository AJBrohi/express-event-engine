import { pool } from "../../db";

const createEventQueries = async (payload: any, id: number) => {
  const { title, description, category, date, location, total_seats, price } =
    payload;

  const result = await pool.query(
    `
    INSERT INTO events (title, description, category, date, location, total_seats, available_seats, price, organizer_id) VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8) RETURNING *
    `,
    [title, description, category, date, location, total_seats, price, id],
  );

  return result;
};

const getEventQueries = () => {
  const result = pool.query(`
      SELECT * FROM events ORDER BY created_at DESC
    `);

  return result;
};

export const eventRepository = { createEventQueries, getEventQueries };
