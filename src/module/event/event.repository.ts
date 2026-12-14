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

const getEventQueries = async () => {
  const result = await pool.query(`
      SELECT * FROM events ORDER BY created_at DESC
    `);

  return result;
};

const getEventByIDQueries = async (id: any) => {
  const result = await pool.query(
    `
      SELECT events.*, users.id, users.name, users.email FROM events INNER JOIN users ON events.organizer_id = users.id WHERE event.id=$1
    `,
    [id],
  );

  return result;
};

export const eventRepository = {
  createEventQueries,
  getEventQueries,
  getEventByIDQueries,
};
