import { eventRepository } from "./event.repository";

const createEventIntoDB = (payload: any, id: number) => {
  return eventRepository.createEventQueries(payload, id);
};

const getEventFromDB = () => {
  return eventRepository.getEventQueries();
};

export const eventService = { createEventIntoDB, getEventFromDB };
