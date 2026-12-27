# Express Event Engine - Event and Ticket Booking API

Express Event Engine is a TypeScript and Express REST API for community event management and ticket booking, backed by PostgreSQL.

**Live API:** [https://express-event-engine.vercel.app](https://express-event-engine.vercel.app)

## Features

- Registration and login with JWT authentication
- Attendee and organizer roles, with ownership checks on events and bookings
- Event creation, updates, deletion, and search
- Ticket booking and cancellation with automatic seat counts
- Database transactions and row locks that prevent overselling
- Request validation and consistent error responses

The API is deployed on Vercel with a Neon PostgreSQL database.

## Video walkthrough

Short videos explaining how the main security features work.

| Topic | Video |
| --- | --- |
| JWT authentication flow | [Watch](https://drive.google.com/file/d/1653lqlvRqiYVRG2i0N-xVk6ttcj2oR-k/view) |
| Role-based authorization | [Watch](https://drive.google.com/file/d/1PV5L2wvjSLROZoLPwi7h_AcbXi7sem4b/view) |

## Technology

- Node.js 22.x or 24.x
- TypeScript
- Express 5
- PostgreSQL with `pg`
- Zod request validation
- JWT authentication
- bcrypt password hashing via `bcrypt-ts`

## Setup

### 1. Clone and install

```bash
git clone https://github.com/AJBrohi/express-event-engine.git
cd express-event-engine
npm install
```

### 2. Configure PostgreSQL

Create a PostgreSQL database, then copy [.env.example](./.env.example) to `.env` and replace the placeholders:

```env
PORT=5000
DATABASE_URL=postgresql://USER:PASSWORD@HOST:PORT/DATABASE
JWT_SECRET=replace_with_a_long_random_secret
JWT_EXPIRES_IN=7d
```

Never commit `.env` or real credentials. `JWT_EXPIRES_IN` defaults to `1d` when omitted.

### 3. Start the server

```bash
npm run dev
```

The server initializes the `users`, `events`, and `bookings` tables before listening. Verify it with `GET http://localhost:5000/`.

## Tests

```bash
npm test
```

Run strict TypeScript checking with:

```bash
npx tsc --noEmit
```

The tests cover endpoint behavior, permissions, and transaction ordering. They use repository stubs and mocked PostgreSQL clients, so no database is needed to run them.

## Authentication

Protected endpoints accept either header form:

```http
Authorization: Bearer <JWT_TOKEN>
Authorization: <JWT_TOKEN>
```

The JWT contains `id` and `role`. Authentication reloads the current database role before authorization. Only organizers can create events, and only the organizer who owns an event can update or delete it. Booking endpoints allow authenticated attendees and organizers.

## API endpoints

### 1. Register a user

`POST /api/v1/auth/signup` - public

```json
{
  "name": "Nusrat Jahan",
  "email": "nusrat@example.com",
  "password": "securePassword123",
  "role": "organizer"
}
```

- `role` is optional and defaults to `attendee`.
- `201` returns the public user fields; password values are never returned.
- `400` for invalid input.
- `409` when the email is already registered.

### 2. Log in

`POST /api/v1/auth/login` - public

```json
{
  "email": "nusrat@example.com",
  "password": "securePassword123"
}
```

- `200` returns `data.token` and public user fields.
- `400` for invalid input.
- `401` for unknown email or incorrect password, using the same message for both.

### 3. Create an event

`POST /api/v1/events` - organizer only

```json
{
  "title": "Dhaka Cloud and DevOps Conference",
  "description": "A full day of talks on Kubernetes and observability.",
  "category": "tech",
  "date": "2027-06-10T04:00:00.000Z",
  "location": "Agargaon, Dhaka",
  "total_seats": 50,
  "price": 1500.00
}
```

- `201` when created.
- `available_seats` is initialized to `total_seats`.
- `organizer_id` is taken from the authenticated user, never the request body.
- `400` invalid input; `401` missing/invalid token; `403` caller is not an organizer.

### 4. List events

`GET /api/v1/events` - public

Results are ordered by `created_at` descending.

Optional query:

```text
GET /api/v1/events?search=cloud
```

`search` performs a case-insensitive partial match on event title or description. An empty result is `200` with `data: []`.

### 5. Get one event

`GET /api/v1/events/:id` - public

- `id` must be a positive integer.
- `200` returns the event with nested `organizer` containing `id`, `name`, and `email`.
- `400` invalid ID; `404` event not found.

### 6. Update an event

`PATCH /api/v1/events/:id` - organizer who owns the event

```json
{
  "title": "Dhaka Cloud Conference 2027",
  "total_seats": 60
}
```

Updatable fields are `title`, `description`, `category`, `date`, `location`, `total_seats`, and `price`. At least one field is required.

When `total_seats` changes, confirmed tickets are counted and `available_seats` is recalculated as `new_total_seats - confirmed_tickets`. A lower-than-sold total returns `400`. The update runs in a transaction that locks the event row, so a simultaneous booking cannot be overwritten.

- `200` when updated.
- `400` invalid/empty input or insufficient total seat capacity.
- `401` missing/invalid token.
- `403` caller is not the owner.
- `404` event not found.

### 7. Delete an event

`DELETE /api/v1/events/:id` - organizer who owns the event

- `200` with `data: null` when deleted.
- `400` when confirmed bookings exist.
- `401` missing/invalid token.
- `403` caller is not the owner.
- `404` event not found.

The confirmed-booking check and delete execute in a transaction. Cancelled bookings are removed with the event through cascade delete.

### 8. Book event tickets

`POST /api/v1/bookings` - authenticated attendee or organizer

```json
{
  "event_id": 1,
  "tickets_booked": 2
}
```

- `201` with the created confirmed booking.
- `400` invalid input, event already passed, or insufficient seats.
- `401` missing/invalid token.
- `403` an organizer attempts to book their own event.
- `404` event not found.

Booking locks the event row, verifies availability, decrements seats, calculates `total_price` from the event price, inserts the booking, and commits atomically.

### 9. List current user's bookings

`GET /api/v1/bookings` - authenticated attendee or organizer

- `200` returns only the authenticated user's bookings, newest first.
- Event details are nested in each booking.
- An empty history returns `200` with `data: []`.
- `401` missing/invalid token.

### 10. Cancel a booking

`PATCH /api/v1/bookings/:id/cancel` - authenticated booking owner

- `200` with the updated cancelled booking.
- `400` invalid ID or event has already started.
- `401` missing/invalid token.
- `403` booking belongs to another user.
- `404` booking not found.
- `409` booking is already cancelled.

Cancellation locks the booking and event, updates the booking, restores seats, and commits atomically.

## Response format

Success responses:

```json
{
  "success": true,
  "message": "Operation description",
  "data": {}
}
```

Validation and business-rule errors:

```json
{
  "success": false,
  "message": "Validation Error",
  "errors": [
    {
      "field": "tickets_booked",
      "message": "Must be at least 1"
    }
  ]
}
```

The `errors` array is optional for business-rule failures. Unexpected server/database failures return `500` with a generic message; stack traces and raw SQL errors are not exposed.

## HTTP status reference

| Status | Meaning |
| --- | --- |
| `200` | Successful retrieval, update, or deletion |
| `201` | Resource created |
| `400` | Validation, invalid ID, seat, date, or state violation |
| `401` | Missing, expired, malformed, or invalid JWT |
| `403` | Valid identity lacks role or ownership |
| `404` | User, event, booking, or route not found |
| `409` | Duplicate email or conflicting booking state |
| `500` | Unexpected server or database failure |

## Database

Startup creates three tables:

- `users`: unique email, bcrypt password, attendee/organizer role, timestamps.
- `events`: event details, positive total seats, seat availability, non-negative price, organizer foreign key, timestamps.
- `bookings`: event and attendee foreign keys, positive ticket count, stored total price, confirmed/cancelled status, timestamps.

Booking, cancellation, event updates, and event deletion use transactions and PostgreSQL row locks. Deleting an event cascades to its cancelled and other remaining booking rows, while confirmed bookings block event deletion.

## Repository structure

```text
api/
└── index.mjs              Vercel serverless entry point
src/
├── app.ts                 Express app and route/error middleware
├── server.ts              Database initialization and HTTP startup
├── vercel.ts              App export for the Vercel build
├── config/                Environment configuration
├── db/                    PostgreSQL pool and schema initialization
├── middleware/            JWT auth, Zod validation, and centralized errors
├── module/
│   ├── auth/              Registration and login
│   ├── event/             Event CRUD and search
│   └── bookings/          Booking, history, and cancellation
├── types/                 Shared types and user roles
└── utils/                 Shared application error type
test/
├── auth.test.ts           Registration, login, and middleware tests
├── event.test.ts          Event endpoint and transaction tests
└── bookings.test.ts       Booking endpoint and transaction tests
```
