import assert from "node:assert/strict";
import { once } from "node:events";
import type { Server } from "node:http";
import { after, before, test } from "node:test";
import jwt from "jsonwebtoken";
import app from "../src/app";
import config from "../src/config";
import { pool } from "../src/db";
import { authRepository } from "../src/module/auth/auth.repository";
import { bookingsRepository } from "../src/module/bookings/bookings.repository";
import { AppError } from "../src/utils/AppError";

const testSecret = "booking-test-secret";
const bookingPayload = { event_id: 8, tickets_booked: 2 };
const booking = {
  id: 21,
  ...bookingPayload,
  attendee_id: 1,
  total_price: "3000.00",
  status: "confirmed",
  created_at: "2026-12-18T10:00:00.000Z",
  updated_at: "2026-12-18T10:00:00.000Z",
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
let originalBookTicketQueries: typeof bookingsRepository.bookTicketQueries;
let bookTicketCalls = 0;
let bookingCall: { payload: { event_id: number; tickets_booked: number }; uid: number } | undefined;

before(async () => {
  originalJwtSecret = config.jwt_secret;
  config.jwt_secret = testSecret;
  originalFindUserByID = authRepository.findUserByID;
  originalBookTicketQueries = bookingsRepository.bookTicketQueries;

  authRepository.findUserByID = async (id) =>
    queryResult("SELECT", [
      { id, role: id === 2 ? "organizer" : "attendee" },
    ]);
  bookingsRepository.bookTicketQueries = async (payload, uid) => {
    bookTicketCalls++;
    bookingCall = { payload, uid };
    return queryResult("INSERT", [booking]);
  };

  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  authRepository.findUserByID = originalFindUserByID;
  bookingsRepository.bookTicketQueries = originalBookTicketQueries;
  config.jwt_secret = originalJwtSecret;
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

test("POST /api/v1/bookings", async (t) => {
  await t.test("creates a booking with the authenticated attendee and 201", async () => {
    bookTicketCalls = 0;
    bookingCall = undefined;
    const response = await fetch(`${baseUrl}/api/v1/bookings`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${createToken(1, "attendee")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...bookingPayload, attendee_id: 99 }),
    });

    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), {
      success: true,
      message: "Tickets booked successfully",
      data: booking,
    });
    assert.equal(bookTicketCalls, 1);
    assert.deepEqual(bookingCall, { payload: bookingPayload, uid: 1 });
  });

  await t.test("allows an authenticated organizer to book another organizer's event", async () => {
    const response = await fetch(`${baseUrl}/api/v1/bookings`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${createToken(2, "organizer")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(bookingPayload),
    });

    assert.equal(response.status, 201);
  });

  await t.test("rejects missing authentication and invalid booking input", async () => {
    bookTicketCalls = 0;
    const unauthenticated = await fetch(`${baseUrl}/api/v1/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(bookingPayload),
    });
    const invalid = await fetch(`${baseUrl}/api/v1/bookings`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${createToken(1, "attendee")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ event_id: 0, tickets_booked: 1.5 }),
    });

    assert.equal(unauthenticated.status, 401);
    assert.equal(invalid.status, 400);
    assert.equal(bookTicketCalls, 0);
  });
});

test("booking repository transaction", async (t) => {
  const originalPoolConnect = pool.connect;
  const originalPoolQuery = pool.query;
  const queries: { sql: string; values?: unknown[] }[] = [];
  let releaseCount = 0;
  let eventRows: object[] = [
    {
      organizer_id: 2,
      date: new Date(Date.now() + 60_000),
      available_seats: 5,
      price: 1500,
    },
  ];

  Object.defineProperty(pool, "query", {
    configurable: true,
    value: async () => {
      throw new Error("Booking transaction must use its client");
    },
  });
  Object.defineProperty(pool, "connect", {
    configurable: true,
    value: async () => ({
      query: async (sql: string, values?: unknown[]) => {
        queries.push({ sql, values });
        if (sql.includes("FROM events") && sql.includes("FOR UPDATE")) {
          return queryResult("SELECT", eventRows);
        }
        if (sql.includes("INSERT INTO bookings")) {
          return queryResult("INSERT", [booking]);
        }

        return queryResult(sql.trim(), []);
      },
      release: () => {
        releaseCount++;
      },
    }),
  });

  try {
    await t.test("locks the event, reserves seats, inserts the booking, then commits", async () => {
      const result = await originalBookTicketQueries(bookingPayload, 1);

      assert.deepEqual(result.rows[0], booking);
      assert.equal(queries[0].sql.trim(), "BEGIN");
      assert.match(queries[1].sql, /FROM events[\s\S]*FOR UPDATE/);
      assert.deepEqual(queries[1].values, [bookingPayload.event_id]);
      assert.match(queries[2].sql, /available_seats = available_seats - \$1/);
      assert.deepEqual(queries[2].values, [bookingPayload.tickets_booked, 8]);
      assert.match(queries[3].sql, /INSERT INTO bookings.*VALUES \(\$1, \$2, \$3, \$4\)/s);
      assert.deepEqual(queries[3].values, [8, 1, 2, 3000]);
      assert.equal(queries[4].sql.trim(), "COMMIT");
      assert.equal(releaseCount, 1);
    });

    await t.test("rolls back and releases when a business rule fails", async () => {
      const cases: {
        rows: object[];
        userID: number;
        tickets: number;
        expectedStatus: number;
        expectedMessage: string;
      }[] = [
        {
          rows: [],
          userID: 1,
          tickets: 2,
          expectedStatus: 404,
          expectedMessage: "Event not found",
        },
        {
          rows: [
            {
              organizer_id: 1,
              date: new Date(Date.now() + 60_000),
              available_seats: 5,
            },
          ],
          userID: 1,
          tickets: 2,
          expectedStatus: 403,
          expectedMessage: "Organizers cannot book their own events",
        },
        {
          rows: [
            {
              organizer_id: 2,
              date: new Date(Date.now() - 60_000),
              available_seats: 5,
            },
          ],
          userID: 1,
          tickets: 2,
          expectedStatus: 400,
          expectedMessage: "Event has already passed",
        },
        {
          rows: [
            {
              organizer_id: 2,
              date: new Date(Date.now() + 60_000),
              available_seats: 1,
            },
          ],
          userID: 1,
          tickets: 2,
          expectedStatus: 400,
          expectedMessage: "Insufficient available seats for this event",
        },
      ];

      for (const testCase of cases) {
        queries.length = 0;
        eventRows = testCase.rows;
        await assert.rejects(
          () =>
            originalBookTicketQueries(
              { event_id: 8, tickets_booked: testCase.tickets },
              testCase.userID,
            ),
          (error: unknown) =>
            error instanceof AppError &&
            error.statusCode === testCase.expectedStatus &&
            error.message === testCase.expectedMessage,
        );

        assert.equal(queries[0].sql.trim(), "BEGIN");
        assert.match(queries[1].sql, /FOR UPDATE/);
        assert.equal(queries.at(-1)?.sql.trim(), "ROLLBACK");
        assert.equal(queries.some(({ sql }) => sql.includes("INSERT INTO bookings")), false);
        assert.equal(
          queries.some(({ sql }) => sql.includes("UPDATE events")),
          false,
        );
      }

      assert.equal(releaseCount, 5);
    });
  } finally {
    Object.defineProperty(pool, "connect", {
      configurable: true,
      value: originalPoolConnect,
    });
    Object.defineProperty(pool, "query", {
      configurable: true,
      value: originalPoolQuery,
    });
  }
});
