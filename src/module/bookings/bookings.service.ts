import type { IBooking } from "./bookings.interface";
import { bookingsRepository } from "./bookings.repository";

const bookingEventFromDB = (payload: IBooking, uid: number) => {
  return bookingsRepository.bookTicketQueries(payload, uid);
};

export const bookingsService = { bookingEventFromDB };
