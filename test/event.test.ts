import assert from "node:assert/strict";
import { once } from "node:events";
import type { Server } from "node:http";
import { after, before, test } from "node:test";
import jwt from "jsonwebtoken";
import app from "../src/app";
import config from "../src/config";
import { authRepository } from "../src/module/auth/auth.repository";
import { eventRepository } from "../src/module/event/event.repository";

const testSecret = "event-test-secret";
const eventPayload = {
  title: "TypeScript Advanced Architecture",
  description: "Patterns and modular design.",
  category: "tech",
  date: "2026-12-10T10:00:00.000Z",
  location: "Dhaka Tech Hub",
  total_seats: 50,
  price: 1500,
};
const createdEvent = {
  id: 8,
  ...eventPayload,
  available_seats: 50,
  price: "1500.00",
  organizer_id: 2,
  created_at: "2026-11-15T10:30:00.000Z",
  updated_at: "2026-11-15T10:30:00.000Z",
};
const eventWithOrganizer = {
  ...createdEvent,
  organizer: {
    id: 2,
    name: "Sarah Connor",
    email: "sarah@eventhive.com",
  },
};

const queryResult = (command: string, rows: object[]) => ({
  command,
  rowCount: rows.length,
  oid: 0,
  fields: [],
  rows,
});

const createToken = (id: number, role: "attendee" | "organizer") =>
  jwt.sign({ id, role }, testSecret, {
    algorithm: "HS256",
    expiresIn: "1h",
  });

let server: Server;
let baseUrl: string;
let originalJwtSecret: string;
let originalFindUserByID: typeof authRepository.findUserByID;
let originalCreateEventQueries: typeof eventRepository.createEventQueries;
let originalGetEventQueries: typeof eventRepository.getEventQueries;
let originalGetEventByIDQueries: typeof eventRepository.getEventByIDQueries;
let createdWith: { payload: Record<string, unknown>; id: number } | undefined;
let listedEvents: object[] = [createdEvent];

before(async () => {
  originalJwtSecret = config.jwt_secret;
  config.jwt_secret = testSecret;
  originalFindUserByID = authRepository.findUserByID;
  originalCreateEventQueries = eventRepository.createEventQueries;
  originalGetEventQueries = eventRepository.getEventQueries;
  originalGetEventByIDQueries = eventRepository.getEventByIDQueries;

  authRepository.findUserByID = async (id) =>
    queryResult("SELECT", [
      { id, role: id === 2 ? "organizer" : "attendee" },
    ]);

  eventRepository.createEventQueries = async (payload, id) => {
    createdWith = { payload, id };
    return queryResult("INSERT", [
      {
        ...payload,
        id: createdEvent.id,
        available_seats: payload.total_seats,
        price: Number(payload.price).toFixed(2),
        organizer_id: id,
        created_at: createdEvent.created_at,
        updated_at: createdEvent.updated_at,
      },
    ]);
  };
  eventRepository.getEventQueries = async () =>
    queryResult("SELECT", listedEvents);
  eventRepository.getEventByIDQueries = async (id) =>
    queryResult("SELECT", id === createdEvent.id ? [eventWithOrganizer] : []);

  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  authRepository.findUserByID = originalFindUserByID;
  eventRepository.createEventQueries = originalCreateEventQueries;
  eventRepository.getEventQueries = originalGetEventQueries;
  eventRepository.getEventByIDQueries = originalGetEventByIDQueries;
  config.jwt_secret = originalJwtSecret;
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

test("event endpoints", async (t) => {
  await t.test("creates an event for the authenticated organizer", async () => {
    createdWith = undefined;
    const response = await fetch(`${baseUrl}/api/v1/events`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${createToken(2, "organizer")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...eventPayload, organizer_id: 99 }),
    });

    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), {
      success: true,
      message: "Event created successfully",
      data: createdEvent,
    });
    assert.equal(createdWith?.id, 2);
    assert.equal(createdWith?.payload.organizer_id, undefined);
  });

  await t.test("rejects missing tokens and non-organizer users", async () => {
    const missingToken = await fetch(`${baseUrl}/api/v1/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(eventPayload),
    });
    const attendee = await fetch(`${baseUrl}/api/v1/events`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${createToken(1, "attendee")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(eventPayload),
    });

    assert.equal(missingToken.status, 401);
    assert.equal(attendee.status, 403);
  });

  await t.test("accepts a zero-price event", async () => {
    const response = await fetch(`${baseUrl}/api/v1/events`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${createToken(2, "organizer")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...eventPayload, price: 0 }),
    });

    assert.equal(response.status, 201);
    assert.equal(createdWith?.payload.price, 0);
  });

  await t.test("returns public event results, including an empty list", async () => {
    const response = await fetch(`${baseUrl}/api/v1/events`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      success: true,
      message: "Events retrieved successfully",
      data: [createdEvent],
    });

    listedEvents = [];
    const emptyResponse = await fetch(`${baseUrl}/api/v1/events`);
    assert.equal(emptyResponse.status, 200);
    assert.deepEqual(await emptyResponse.json(), {
      success: true,
      message: "Events retrieved successfully",
      data: [],
    });
  });

  await t.test("returns an individual event with nested organizer details", async () => {
    const response = await fetch(`${baseUrl}/api/v1/events/${createdEvent.id}`);

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      success: true,
      message: "Event retrieved successfully",
      data: eventWithOrganizer,
    });
  });

  await t.test("rejects an invalid event ID", async () => {
    const response = await fetch(`${baseUrl}/api/v1/events/not-an-id`);
    assert.equal(response.status, 400);
  });

  await t.test("returns 404 for an unknown event ID", async () => {
    const response = await fetch(`${baseUrl}/api/v1/events/999`);

    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), {
      success: false,
      message: "Event not found",
    });
  });
});
