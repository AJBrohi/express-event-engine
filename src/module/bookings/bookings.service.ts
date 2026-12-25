import type { IBooking } from "./bookings.interface";
import { bookingsRepository } from "./bookings.repository";

const bookingEventFromDB = (payload: IBooking, uid: number) => {
  return bookingsRepository.bookTicketQueries(payload, uid);
};

const viewBookingFromDB = (uid: number) => {
  return bookingsRepository.viewBookingQueries(uid);
};

const cancelBookingFromDB = (uid: number, bid: number) => {
  return bookingsRepository.cancelBookingQueries(uid, bid);
};

export const bookingsService = {
  bookingEventFromDB,
  viewBookingFromDB,
  cancelBookingFromDB,
};
