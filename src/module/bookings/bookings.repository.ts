import { pool } from "../../db";
import { AppError } from "../../utils/AppError";
import type { IBooking } from "./bookings.interface";

const bookTicketQueries = async (payload: IBooking, uid: number) => {
  const { event_id, tickets_booked } = payload;
  const transaction = await pool.connect();

  try {
    await transaction.query("BEGIN");

    const eventResult = await transaction.query(
      `SELECT organizer_id, date, available_seats, price
       FROM events
       WHERE id = $1
       FOR UPDATE`,
      [event_id],
    );

    const event = eventResult.rows[0];

    if (!event) {
      throw new AppError(404, "Event not found");
    }

    if (event.organizer_id === uid) {
      throw new AppError(403, "Organizers cannot book their own events");
    }

    if (event.date.getTime() <= Date.now()) {
      throw new AppError(400, "Event has already passed");
    }

    if (event.available_seats < tickets_booked) {
      throw new AppError(400, "Insufficient available seats for this event");
    }

    await transaction.query(
      `UPDATE events
       SET available_seats = available_seats - $1, updated_at = NOW()
       WHERE id = $2`,
      [tickets_booked, event_id],
    );

    const totalPrice = event.price * tickets_booked;

    const result = await transaction.query(
      `INSERT INTO bookings (event_id, attendee_id, tickets_booked, total_price) VALUES ($1, $2, $3, $4) RETURNING *
      `,
      [event_id, uid, tickets_booked, totalPrice],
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

export const bookingsRepository = { bookTicketQueries };
