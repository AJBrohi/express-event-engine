import { pool } from "../../db";
import type { IEvent } from "./event.interface";

const createEventQueries = async (payload: IEvent, id: number) => {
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

const getEventByIDQueries = async (id: number) => {
  const result = await pool.query(
    `
      SELECT
      events.id, events.title, events.description, events.category, events.date, events.location, events.total_seats, events.available_seats, events.price, events.organizer_id,
      jsonb_build_object(
        'id', users.id,
        'name', users.name,
        'email', users.email
      ) AS organizer,
      events.created_at,
      events.updated_at
    FROM events
    JOIN users ON events.organizer_id = users.id
    WHERE events.id = $1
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
