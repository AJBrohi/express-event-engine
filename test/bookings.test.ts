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
const cancelledBooking = {
  ...booking,
  status: "cancelled",
  updated_at: "2026-12-20T10:00:00.000Z",
};
const listedBooking = {
  id: booking.id,
  event: {
    id: booking.event_id,
    title: "TypeScript Advanced Architecture",
    date: "2027-01-01T10:00:00.000Z",
    location: "Dhaka Tech Hub",
  },
  tickets_booked: booking.tickets_booked,
  total_price: booking.total_price,
  status: booking.status,
  created_at: booking.created_at,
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
let originalViewBookingQueries: typeof bookingsRepository.viewBookingQueries;
let originalCancelBookingQueries: typeof bookingsRepository.cancelBookingQueries;
let bookTicketCalls = 0;
let bookingCall: { payload: { event_id: number; tickets_booked: number }; uid: number } | undefined;
let listedBookings: object[] = [];
let listedBookingsUserID: number | undefined;
let cancelBookingCall: { uid: number; bid: number } | undefined;
let cancelBookingError: AppError | undefined;

before(async () => {
  originalJwtSecret = config.jwt_secret;
  config.jwt_secret = testSecret;
  originalFindUserByID = authRepository.findUserByID;
  originalBookTicketQueries = bookingsRepository.bookTicketQueries;
  originalViewBookingQueries = bookingsRepository.viewBookingQueries;
  originalCancelBookingQueries = bookingsRepository.cancelBookingQueries;

  authRepository.findUserByID = async (id) =>
    queryResult("SELECT", [
      { id, role: id === 2 ? "organizer" : "attendee" },
    ]);
  bookingsRepository.bookTicketQueries = async (payload, uid) => {
    bookTicketCalls++;
    bookingCall = { payload, uid };
    return queryResult("INSERT", [booking]);
  };
  bookingsRepository.viewBookingQueries = async (uid) => {
    listedBookingsUserID = uid;
    return queryResult("SELECT", listedBookings);
  };
  bookingsRepository.cancelBookingQueries = async (uid, bid) => {
    cancelBookingCall = { uid, bid };
    if (cancelBookingError) {
      throw cancelBookingError;
    }
    return queryResult("UPDATE", [cancelledBooking]);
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
  bookingsRepository.viewBookingQueries = originalViewBookingQueries;
  bookingsRepository.cancelBookingQueries = originalCancelBookingQueries;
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

test("GET /api/v1/bookings", async (t) => {
  await t.test("returns the authenticated user's bookings newest first", async () => {
    listedBookingsUserID = undefined;
    listedBookings = [listedBooking, { ...listedBooking, id: 20 }];
    const response = await fetch(`${baseUrl}/api/v1/bookings`, {
      headers: { Authorization: `Bearer ${createToken(1, "attendee")}` },
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      success: true,
      message: "Bookings retrieved successfully",
      data: listedBookings,
    });
    assert.equal(listedBookingsUserID, 1);
  });

  await t.test("returns an empty array and requires authentication", async () => {
    listedBookings = [];
    const emptyResponse = await fetch(`${baseUrl}/api/v1/bookings`, {
      headers: { Authorization: `Bearer ${createToken(1, "attendee")}` },
    });
    const unauthenticatedResponse = await fetch(
      `${baseUrl}/api/v1/bookings`,
    );

    assert.equal(emptyResponse.status, 200);
    assert.deepEqual(await emptyResponse.json(), {
      success: true,
      message: "Bookings retrieved successfully",
      data: [],
    });
    assert.equal(unauthenticatedResponse.status, 401);
  });
});

test("PATCH /api/v1/bookings/:id/cancel", async (t) => {
  await t.test("returns the cancelled booking for its authenticated owner", async () => {
    cancelBookingCall = undefined;
    cancelBookingError = undefined;
    const response = await fetch(
      `${baseUrl}/api/v1/bookings/${booking.id}/cancel`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${createToken(1, "attendee")}`,
        },
      },
    );

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      success: true,
      message: "Booking cancelled successfully",
      data: cancelledBooking,
    });
    assert.deepEqual(cancelBookingCall, { uid: 1, bid: booking.id });
  });

  await t.test("rejects missing authentication and invalid booking IDs", async () => {
    const unauthenticatedResponse = await fetch(
      `${baseUrl}/api/v1/bookings/${booking.id}/cancel`,
      { method: "PATCH" },
    );
    const invalidIDResponse = await fetch(
      `${baseUrl}/api/v1/bookings/not-an-id/cancel`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${createToken(1, "attendee")}`,
        },
      },
    );

    assert.equal(unauthenticatedResponse.status, 401);
    assert.equal(invalidIDResponse.status, 400);
  });

  await t.test("forwards cancellation business errors", async () => {
    for (const error of [
      new AppError(404, "Booking not found"),
      new AppError(403, "Attendee Mismatched"),
      new AppError(409, "Booking already cancelled"),
      new AppError(400, "Event already passed"),
    ]) {
      cancelBookingError = error;
      const response = await fetch(
        `${baseUrl}/api/v1/bookings/${booking.id}/cancel`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${createToken(1, "attendee")}`,
          },
        },
      );

      assert.equal(response.status, error.statusCode);
      assert.deepEqual(await response.json(), {
        success: false,
        message: error.message,
      });
    }
    cancelBookingError = undefined;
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

test("booking cancellation transaction", async (t) => {
  const originalPoolConnect = pool.connect;
  const queries: { sql: string; values?: unknown[] }[] = [];
  let releaseCount = 0;
  let bookingRows: object[] = [
    { ...booking, attendee_id: 1, status: "confirmed" },
  ];
  let eventRows: object[] = [
    { id: 8, date: new Date(Date.now() + 60_000), available_seats: 3 },
  ];
  let failEventUpdate = false;

  Object.defineProperty(pool, "connect", {
    configurable: true,
    value: async () => ({
      query: async (sql: string, values?: unknown[]) => {
        queries.push({ sql, values });
        if (/FROM bookings/i.test(sql)) {
          return queryResult("SELECT", bookingRows);
        }
        if (/FROM events/i.test(sql)) {
          return queryResult("SELECT", eventRows);
        }
        if (/UPDATE bookings/i.test(sql)) {
          return queryResult("UPDATE", [cancelledBooking]);
        }
        if (/UPDATE events/i.test(sql)) {
          if (failEventUpdate) {
            throw new Error("event inventory update failed");
          }
          return queryResult("UPDATE", []);
        }

        return queryResult(sql.trim(), []);
      },
      release: () => {
        releaseCount++;
      },
    }),
  });

  try {
    await t.test("locks booking and event, updates both, and commits", async () => {
      const result = await originalCancelBookingQueries(1, booking.id);

      assert.deepEqual(result.rows[0], cancelledBooking);
      assert.equal(queries[0].sql.trim(), "BEGIN");
      assert.match(queries[1].sql, /FROM bookings.*FOR UPDATE/i);
      assert.deepEqual(queries[1].values, [booking.id]);
      assert.match(queries[2].sql, /FROM events.*FOR UPDATE/i);
      assert.deepEqual(queries[2].values, [booking.event_id]);
      assert.match(queries[3].sql, /UPDATE bookings.*RETURNING \*/is);
      assert.deepEqual(queries[3].values, [booking.id, 1]);
      assert.match(queries[4].sql, /UPDATE events SET available_seats = \$1/i);
      assert.deepEqual(queries[4].values, [5, booking.event_id]);
      assert.equal(queries[5].sql.trim(), "COMMIT");
      assert.equal(releaseCount, 1);
    });

    await t.test("rolls back for missing, non-owned, cancelled, or past bookings", async () => {
      const cases = [
        {
          bookings: [],
          events: eventRows,
          uid: 1,
          status: 404,
          message: "Booking not found",
          eventQueryExpected: false,
        },
        {
          bookings: [{ ...booking, attendee_id: 2, status: "confirmed" }],
          events: eventRows,
          uid: 1,
          status: 403,
          message: "Attendee Mismatched",
          eventQueryExpected: false,
        },
        {
          bookings: [{ ...booking, attendee_id: 1, status: "cancelled" }],
          events: eventRows,
          uid: 1,
          status: 409,
          message: "Booking already cancelled",
          eventQueryExpected: false,
        },
        {
          bookings: [{ ...booking, attendee_id: 1, status: "confirmed" }],
          events: [
            { id: 8, date: new Date(Date.now() - 60_000), available_seats: 3 },
          ],
          uid: 1,
          status: 400,
          message: "Event already passed",
          eventQueryExpected: true,
        },
        {
          bookings: [{ ...booking, attendee_id: 1, status: "confirmed" }],
          events: [],
          uid: 1,
          status: 404,
          message: "Event not found",
          eventQueryExpected: true,
        },
      ];

      for (const testCase of cases) {
        queries.length = 0;
        bookingRows = testCase.bookings;
        eventRows = testCase.events;
        await assert.rejects(
          () => originalCancelBookingQueries(testCase.uid, booking.id),
          (error: unknown) =>
            error instanceof AppError &&
            error.statusCode === testCase.status &&
            error.message === testCase.message,
        );

        assert.equal(queries[0].sql.trim(), "BEGIN");
        assert.equal(
          queries.some(({ sql }) => /FROM events/i.test(sql)),
          testCase.eventQueryExpected,
        );
        assert.equal(queries.at(-1)?.sql.trim(), "ROLLBACK");
        assert.equal(
          queries.some(({ sql }) => /UPDATE (bookings|events)/i.test(sql)),
          false,
        );
      }

      assert.equal(releaseCount, 6);
    });

    await t.test("rolls back and releases if restoring inventory fails", async () => {
      queries.length = 0;
      bookingRows = [{ ...booking, attendee_id: 1, status: "confirmed" }];
      eventRows = [
        { id: 8, date: new Date(Date.now() + 60_000), available_seats: 3 },
      ];
      failEventUpdate = true;

      await assert.rejects(
        () => originalCancelBookingQueries(1, booking.id),
        /event inventory update failed/,
      );
      assert.equal(queries.at(-1)?.sql.trim(), "ROLLBACK");
      assert.equal(releaseCount, 7);
    });
  } finally {
    Object.defineProperty(pool, "connect", {
      configurable: true,
      value: originalPoolConnect,
    });
  }
});
