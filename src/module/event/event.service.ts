import { AppError } from "../../utils/AppError";
import type { IEvent, PartialEvent } from "./event.interface";
import { eventRepository } from "./event.repository";

const createEventIntoDB = (payload: IEvent, id: number) => {
  return eventRepository.createEventQueries(payload, id);
};

const getEventFromDB = async (search?: string) => {
  return await eventRepository.getEventQueries(search);
};

const getEventByIDFromDB = async (id: number) => {
  return await eventRepository.getEventByIDQueries(id);
};

const updateEventByIDFromDB = async (
  payload: PartialEvent,
  eid: number,
  uid: number,
) => {
  const event = await eventRepository.getEventByIDQueries(eid);

  if (event.rowCount === 0) {
    throw new AppError(404, "Event not found");
  }

  if (event.rows[0].organizer_id !== uid) {
    throw new AppError(403, "Not the owner");
  }

  return await eventRepository.updateEventQueries(payload, eid);
};

const deleteEventByIDFromDB = async (eid: number, uid: number) => {
  const event = await eventRepository.getEventByIDQueries(eid);

  if (event.rowCount === 0) {
    throw new AppError(404, "Event not found");
  }

  if (event.rows[0].organizer_id !== uid) {
    throw new AppError(403, "Not the owner");
  }

  return await eventRepository.deleteEventQueries(eid);
};

export const eventService = {
  createEventIntoDB,
  getEventFromDB,
  getEventByIDFromDB,
  updateEventByIDFromDB,
  deleteEventByIDFromDB,
};
