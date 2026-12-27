import jwt from "jsonwebtoken";
import assert from "node:assert/strict";
import { once } from "node:events";
import type { Server } from "node:http";
import { after, before, test } from "node:test";
import app from "../src/app";
import config from "../src/config";
import { pool } from "../src/db";
import { authRepository } from "../src/module/auth/auth.repository";
import type { PartialEvent } from "../src/module/event/event.interface";
import { eventRepository } from "../src/module/event/event.repository";
import { AppError } from "../src/utils/AppError";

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
    email: "sarah@example.com",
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
let originalUpdateEventQueries: typeof eventRepository.updateEventQueries;
let originalDeleteEventQueries: typeof eventRepository.deleteEventQueries;
let createdWith: { payload: Record<string, unknown>; id: number } | undefined;
let updatedWith: { payload: PartialEvent; id: number } | undefined;
let hasConfirmedBooking = false;
let deletedEventID: number | undefined;
let listedEvents: object[] = [createdEvent];
let listedSearch: string | undefined;

before(async () => {
  originalJwtSecret = config.jwt_secret;
  config.jwt_secret = testSecret;
  originalFindUserByID = authRepository.findUserByID;
  originalCreateEventQueries = eventRepository.createEventQueries;
  originalGetEventQueries = eventRepository.getEventQueries;
  originalGetEventByIDQueries = eventRepository.getEventByIDQueries;
  originalUpdateEventQueries = eventRepository.updateEventQueries;
  originalDeleteEventQueries = eventRepository.deleteEventQueries;

  authRepository.findUserByID = async (id) =>
    queryResult("SELECT", [
      { id, role: id === 2 || id === 3 ? "organizer" : "attendee" },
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
  eventRepository.getEventQueries = async (search) => {
    listedSearch = search;
    return queryResult("SELECT", listedEvents);
  };
  eventRepository.getEventByIDQueries = async (id) =>
    queryResult("SELECT", id === createdEvent.id ? [eventWithOrganizer] : []);
  eventRepository.updateEventQueries = async (payload, id) => {
    updatedWith = { payload, id };
    const updatedEvent = {
      ...createdEvent,
      ...payload,
      available_seats: payload.total_seats ?? createdEvent.available_seats,
      price:
        payload.price === undefined
          ? createdEvent.price
          : Number(payload.price).toFixed(2),
      updated_at: "2026-12-18T02:00:00.000Z",
    };

    return queryResult("UPDATE", [updatedEvent]);
  };
  eventRepository.deleteEventQueries = async (id) => {
    deletedEventID = id;
    if (hasConfirmedBooking) {
      throw new AppError(400, "Cannot delete an event with confirmed bookings");
    }

    return queryResult("DELETE", []);
  };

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
  eventRepository.updateEventQueries = originalUpdateEventQueries;
  eventRepository.deleteEventQueries = originalDeleteEventQueries;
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

  await t.test(
    "returns public event results, including an empty list",
    async () => {
      listedSearch = undefined;
      const response = await fetch(`${baseUrl}/api/v1/events`);
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), {
        success: true,
        message: "Events retrieved successfully",
        data: [createdEvent],
      });
      assert.equal(listedSearch, undefined);

      listedEvents = [];
      const emptyResponse = await fetch(`${baseUrl}/api/v1/events`);
      assert.equal(emptyResponse.status, 200);
      assert.deepEqual(await emptyResponse.json(), {
        success: true,
        message: "Events retrieved successfully",
        data: [],
      });
    },
  );

  await t.test(
    "passes the optional search query to event listing",
    async () => {
      listedSearch = undefined;
      listedEvents = [createdEvent];
      const response = await fetch(
        `${baseUrl}/api/v1/events?search=TypeScript`,
      );

      assert.equal(response.status, 200);
      assert.equal(listedSearch, "TypeScript");
    },
  );

  await t.test(
    "returns an individual event with nested organizer details",
    async () => {
      const response = await fetch(
        `${baseUrl}/api/v1/events/${createdEvent.id}`,
      );

      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), {
        success: true,
        message: "Event retrieved successfully",
        data: eventWithOrganizer,
      });
    },
  );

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

  await t.test(
    "updates only the supplied fields for the event owner",
    async () => {
      updatedWith = undefined;
      const response = await fetch(
        `${baseUrl}/api/v1/events/${createdEvent.id}`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${createToken(2, "organizer")}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ title: "Updated event title" }),
        },
      );

      const updatedEvent = {
        ...createdEvent,
        title: "Updated event title",
        updated_at: "2026-12-18T02:00:00.000Z",
      };
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), {
        success: true,
        message: "Event updated successfully",
        data: updatedEvent,
      });
      assert.deepEqual(updatedWith, {
        payload: { title: "Updated event title" },
        id: createdEvent.id,
      });
    },
  );

  await t.test("rejects empty and invalid update bodies", async () => {
    const emptyBody = await fetch(
      `${baseUrl}/api/v1/events/${createdEvent.id}`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${createToken(2, "organizer")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      },
    );
    const invalidBody = await fetch(
      `${baseUrl}/api/v1/events/${createdEvent.id}`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${createToken(2, "organizer")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ total_seats: 0 }),
      },
    );

    assert.equal(emptyBody.status, 400);
    assert.equal(invalidBody.status, 400);
  });

  await t.test(
    "rejects unauthenticated and non-owner update requests",
    async () => {
      const missingToken = await fetch(
        `${baseUrl}/api/v1/events/${createdEvent.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: "Updated title" }),
        },
      );
      const attendee = await fetch(
        `${baseUrl}/api/v1/events/${createdEvent.id}`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${createToken(1, "attendee")}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ title: "Updated title" }),
        },
      );
      const otherOrganizer = await fetch(
        `${baseUrl}/api/v1/events/${createdEvent.id}`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${createToken(3, "organizer")}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ title: "Updated title" }),
        },
      );

      assert.equal(missingToken.status, 401);
      assert.equal(attendee.status, 403);
      assert.equal(otherOrganizer.status, 403);
    },
  );

  await t.test("returns 404 when updating an unknown event", async () => {
    const response = await fetch(`${baseUrl}/api/v1/events/999`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${createToken(2, "organizer")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ title: "Updated title" }),
    });

    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), {
      success: false,
      message: "Event not found",
    });
  });

  await t.test(
    "recalculates availability and rejects totals below confirmed tickets",
    async () => {
      const originalPoolConnect = pool.connect;
      const queries: { sql: string; values?: unknown[] }[] = [];

      let releaseCount = 0;

      Object.defineProperty(pool, "connect", {
        configurable: true,
        value: async () => ({
          query: async (sql: string, values?: unknown[]) => {
            queries.push({ sql, values });
            if (sql.includes("FOR UPDATE")) {
              return queryResult("SELECT", [{ id: 8 }]);
            }
            if (sql.includes("SUM(tickets_booked)")) {
              return queryResult("SELECT", [{ sold: "10" }]);
            }

            return queryResult("UPDATE", [
              { ...createdEvent, total_seats: 60, available_seats: 50 },
            ]);
          },
          release: () => {
            releaseCount++;
          },
        }),
      });

      try {
        const result = await originalUpdateEventQueries({ total_seats: 60 }, 8);
        assert.equal(result.rows[0].available_seats, 50);
        assert.equal(queries.length, 5);
        assert.equal(queries[0].sql, "BEGIN");
        assert.match(queries[1].sql, /FROM events.*FOR UPDATE/s);
        assert.equal(queries[4].sql, "COMMIT");
        assert.deepEqual(queries[3].values, [
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          60,
          50,
          undefined,
          8,
        ]);

        queries.length = 0;
        await assert.rejects(
          () => originalUpdateEventQueries({ total_seats: 9 }, 8),
          (error: unknown) =>
            error instanceof AppError &&
            error.statusCode === 400 &&
            error.message ===
              "Total seats cannot be lower than confirmed tickets",
        );
        assert.equal(queries.length, 4);
        assert.equal(queries[3].sql, "ROLLBACK");

        queries.length = 0;
        await originalUpdateEventQueries({ title: "Updated title" }, 8);
        assert.equal(queries.length, 4);
        assert.equal(queries[2].values?.[6], null);
        assert.equal(releaseCount, 3);
      } finally {
        Object.defineProperty(pool, "connect", {
          configurable: true,
          value: originalPoolConnect,
        });
      }
    },
  );

  await t.test(
    "deletes an owned event when it has no confirmed bookings",
    async () => {
      hasConfirmedBooking = false;
      deletedEventID = undefined;
      const response = await fetch(
        `${baseUrl}/api/v1/events/${createdEvent.id}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${createToken(2, "organizer")}`,
          },
        },
      );

      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), {
        success: true,
        message: "Event deleted successfully",
        data: null,
      });
      assert.equal(deletedEventID, createdEvent.id);
    },
  );

  await t.test("refuses deletion when a confirmed booking exists", async () => {
    hasConfirmedBooking = true;
    const response = await fetch(
      `${baseUrl}/api/v1/events/${createdEvent.id}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${createToken(2, "organizer")}`,
        },
      },
    );

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), {
      success: false,
      message: "Cannot delete an event with confirmed bookings",
    });
  });

  await t.test(
    "rejects unauthorized and non-owner deletion requests",
    async () => {
      const missingToken = await fetch(
        `${baseUrl}/api/v1/events/${createdEvent.id}`,
        { method: "DELETE" },
      );
      const attendee = await fetch(
        `${baseUrl}/api/v1/events/${createdEvent.id}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${createToken(1, "attendee")}`,
          },
        },
      );
      const otherOrganizer = await fetch(
        `${baseUrl}/api/v1/events/${createdEvent.id}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${createToken(3, "organizer")}`,
          },
        },
      );

      assert.equal(missingToken.status, 401);
      assert.equal(attendee.status, 403);
      assert.equal(otherOrganizer.status, 403);
    },
  );

  await t.test(
    "returns 400 for an invalid ID and 404 for a missing event",
    async () => {
      const invalidID = await fetch(`${baseUrl}/api/v1/events/not-an-id`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${createToken(2, "organizer")}`,
        },
      });
      const missingEvent = await fetch(`${baseUrl}/api/v1/events/999`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${createToken(2, "organizer")}`,
        },
      });

      assert.equal(invalidID.status, 400);
      assert.equal(missingEvent.status, 404);
    },
  );

  await t.test(
    "repository handles deletion transaction and concurrent disappearance",
    async () => {
      const originalPoolConnect = pool.connect;
      const queries: { sql: string; values?: unknown[] }[] = [];
      let confirmedBookingRows: object[] = [];
      let lockedEventRows: object[] = [{ organizer_id: 2 }];
      let releaseCount = 0;

      Object.defineProperty(pool, "connect", {
        configurable: true,
        value: async () => ({
          query: async (sql: string, values?: unknown[]) => {
            queries.push({ sql, values });
            if (sql.includes("FROM events")) {
              return queryResult("SELECT", lockedEventRows);
            }
            if (sql.includes("FROM bookings")) {
              return queryResult("SELECT", confirmedBookingRows);
            }

            return queryResult(sql.includes("DELETE") ? "DELETE" : sql, []);
          },
          release: () => {
            releaseCount++;
          },
        }),
      });

      try {
        await originalDeleteEventQueries(8);
        const successfulDeleteQueries = [...queries];

        queries.length = 0;
        confirmedBookingRows = [{ id: 21 }];
        await assert.rejects(
          () => originalDeleteEventQueries(8),
          (error: unknown) =>
            error instanceof AppError &&
            error.statusCode === 400 &&
            error.message === "Cannot delete an event with confirmed bookings",
        );
        const rejectedDeleteQueries = [...queries];

        queries.length = 0;
        confirmedBookingRows = [];
        lockedEventRows = [];
        await assert.rejects(
          () => originalDeleteEventQueries(8),
          (error: unknown) =>
            error instanceof AppError &&
            error.statusCode === 404 &&
            error.message === "Event not found",
        );
        const missingEventQueries = [...queries];

        assert.equal(successfulDeleteQueries[0].sql.trim(), "BEGIN");
        assert.match(
          successfulDeleteQueries[1].sql,
          /FROM events.*FOR UPDATE/s,
        );
        assert.deepEqual(successfulDeleteQueries[1].values, [8]);
        assert.match(
          successfulDeleteQueries[2].sql,
          /status\s*=\s*'confirmed'/,
        );
        assert.deepEqual(successfulDeleteQueries[2].values, [8]);
        assert.match(successfulDeleteQueries[3].sql, /DELETE FROM events/);
        assert.deepEqual(successfulDeleteQueries[3].values, [8]);
        assert.equal(successfulDeleteQueries[4].sql.trim(), "COMMIT");

        assert.deepEqual(
          rejectedDeleteQueries.map(({ sql }) => sql.trim()),
          [
            "BEGIN",
            successfulDeleteQueries[1].sql.trim(),
            successfulDeleteQueries[2].sql.trim(),
            "ROLLBACK",
          ],
        );
        assert.deepEqual(
          missingEventQueries.map(({ sql }) => sql.trim()),
          ["BEGIN", successfulDeleteQueries[1].sql.trim(), "ROLLBACK"],
        );
        assert.equal(releaseCount, 3);
      } finally {
        Object.defineProperty(pool, "connect", {
          configurable: true,
          value: originalPoolConnect,
        });
      }
    },
  );
});
