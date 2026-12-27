import { pool } from "../../db";
import { AppError } from "../../utils/AppError";
import type { IEvent, PartialEvent } from "./event.interface";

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

const getEventQueries = async (search?: string) => {
  const result = search
    ? await pool.query(
        `
        SELECT * FROM events
        WHERE title ILIKE $1 OR description ILIKE $1
        ORDER BY created_at DESC
        `,
        [`%${search}%`],
      )
    : await pool.query(`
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

const updateEventQueries = async (payload: PartialEvent, id: number) => {
  const { title, description, category, date, location, total_seats, price } =
    payload;
  const transaction = await pool.connect();

  try {
    await transaction.query("BEGIN");

    const locked = await transaction.query(
      `SELECT id FROM events WHERE id = $1 FOR UPDATE`,
      [id],
    );

    if (locked.rows.length === 0) {
      throw new AppError(404, "Event not found");
    }

    let availableSeats: number | null = null;

    if (total_seats !== undefined) {
      const soldResult = await transaction.query(
        `SELECT COALESCE(SUM(tickets_booked), 0) AS sold
         FROM bookings
         WHERE event_id = $1 AND status = 'confirmed'`,
        [id],
      );
      const soldCount = Number(soldResult.rows[0].sold);

      if (total_seats < soldCount) {
        throw new AppError(
          400,
          "Total seats cannot be lower than confirmed tickets",
        );
      }

      availableSeats = total_seats - soldCount;
    }

    const result = await transaction.query(
      `UPDATE events
       SET
         title = COALESCE($1, title),
         description = COALESCE($2, description),
         category = COALESCE($3, category),
         date = COALESCE($4, date),
         location = COALESCE($5, location),
         total_seats = COALESCE($6, total_seats),
         available_seats = COALESCE($7, available_seats),
         price = COALESCE($8, price),
         updated_at = NOW()
       WHERE id = $9
       RETURNING *`,
      [
        title,
        description,
        category,
        date,
        location,
        total_seats,
        availableSeats,
        price,
        id,
      ],
    );

    await transaction.query("COMMIT");
    return result;
  } catch (error) {
    await transaction.query("ROLLBACK");
    throw error;
  } finally {
    transaction.release();
  }
};

const deleteEventQueries = async (id: number) => {
  const safeTransaction = await pool.connect();

  try {
    await safeTransaction.query(`BEGIN`);

    const locked = await safeTransaction.query(
      `SELECT organizer_id FROM events WHERE id = $1 FOR UPDATE `,
      [id],
    );

    if (locked.rowCount === 0) {
      throw new AppError(404, "Event not found");
    }

    const confirmedBookings = await safeTransaction.query(
      `
     SELECT 1 FROM bookings WHERE event_id=$1 AND status='confirmed' LIMIT 1
    `,
      [id],
    );

    if (confirmedBookings.rows.length > 0) {
      throw new AppError(400, "Cannot delete an event with confirmed bookings");
    }

    const result = await safeTransaction.query(
      `
    DELETE FROM events WHERE id=$1
    `,
      [id],
    );

    await safeTransaction.query(`COMMIT`);

    return result;
  } catch (error) {
    await safeTransaction.query("ROLLBACK");
    throw error;
  } finally {
    safeTransaction.release();
  }
};

export const eventRepository = {
  createEventQueries,
  getEventQueries,
  getEventByIDQueries,
  updateEventQueries,
  deleteEventQueries,
};