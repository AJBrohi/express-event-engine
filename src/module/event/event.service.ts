import type { IEvent } from "./event.interface";
import { eventRepository } from "./event.repository";

const createEventIntoDB = (payload: IEvent, id: number) => {
  return eventRepository.createEventQueries(payload, id);
};

const getEventFromDB = async () => {
  return await eventRepository.getEventQueries();
};

const getEventByIDFromDB = async (id: number) => {
  return await eventRepository.getEventByIDQueries(id);
};

export const eventService = {
  createEventIntoDB,
  getEventFromDB,
  getEventByIDFromDB,
};
