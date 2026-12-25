# EventHive - Event and Ticket Booking API

EventHive is a TypeScript and Express backend for a community event and ticket booking platform. It is being developed to meet the requirements in the Assignment 2 specification.

## Project status

The project has the Express and PostgreSQL foundation, shared validation and error handling, user registration, login, JWT authentication, event management with optional search, and transactional booking creation, listing, and cancellation. Complete API documentation, deployment, and submission materials remain.

## Requirements

- Node.js 22.x or 24.x
- npm
- PostgreSQL

## Run locally

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a `.env` file in the project root and configure the server port and PostgreSQL connection:

   ```env
   PORT=5000
   DATABASE_URL=postgresql://USER:PASSWORD@HOST:PORT/DATABASE
   JWT_SECRET=replace_with_a_long_random_secret
   JWT_EXPIRES_IN=7d
   ```

   Replace the database URL and JWT secret with local values. Keep `.env` local; it is excluded by `.gitignore`.

3. Start the development server:

   ```bash
   npm run dev
   ```

   The server initializes the database schema before listening for requests.

4. Open `http://localhost:5000/` to verify the server responds.

## Tests

Run the signup, login, authentication middleware, event, and booking tests with:

```bash
npm test
```

These tests exercise the HTTP routes and middleware with repository stubs, so they do not need a live database.
The current suite contains 53 passing tests. Transaction and concurrency tests use mocked PostgreSQL clients, so live database behavior has not yet been exercised.

## Implemented API

### User registration

- `POST /api/v1/auth/signup` (public)
- Required body fields: `name`, `email`, and `password`
- Optional `role`: `attendee` or `organizer`; defaults to `attendee`
- Success: `201` with the created user's public fields (never the password)
- Errors: `400` for invalid input and `409` when the email is already registered

### User login

- `POST /api/v1/auth/login` (public)
- Required body fields: `email` and `password`
- Success: `200` with a JWT in `data.token` and the public user fields
- The token includes the user's `id` and `role` and expires according to `JWT_EXPIRES_IN`
- Errors: `400` for invalid input and `401` with the same message for an unknown email or incorrect password

The authentication middleware verifies signed, unexpired tokens, accepts either `Authorization: Bearer <token>` or `Authorization: <token>`, and attaches the current user's `id` and `role` to `req.user`. Event creation, update, and deletion are restricted to organizers; update and deletion also check event ownership.

### Events

- `POST /api/v1/events` (organizer only): creates an event using the authenticated organizer ID and initializes `available_seats` to `total_seats`.
- `GET /api/v1/events` (public): returns events ordered newest first.
- Optional `search` query parameter: case-insensitive partial matching on event title or description, for example `GET /api/v1/events?search=TypeScript`.
- `GET /api/v1/events/:id` (public): returns one event with nested organizer `id`, `name`, and `email`; the ID must be a positive integer, and a missing event returns `404`.
- `PATCH /api/v1/events/:id` (organizer and owner): updates supplied fields. When `total_seats` changes, it cannot be lower than confirmed tickets and `available_seats` is recalculated.
- `DELETE /api/v1/events/:id` (organizer and owner): deletes an event only when it has no confirmed bookings. The check and delete run in a transaction; bookings are removed by the database's event foreign-key cascade.
- Event creation requires `title`, `description`, `category`, ISO `date`, `location`, positive integer `total_seats`, and non-negative numeric `price`.

### Bookings

- `POST /api/v1/bookings` (authenticated attendee or organizer): accepts positive integer `event_id` and `tickets_booked`; the attendee ID comes from the authenticated user.
- Booking rejects missing events (`404`), booking one's own event (`403`), past events (`400`), and insufficient seats (`400`).
- Seat reservation and booking insertion run in one transaction after locking the event row, preventing concurrent bookings from overselling seats. The database calculates `total_price` from the event's current price.
- `GET /api/v1/bookings` (authenticated): returns the current user's bookings newest first, including event details; an empty history returns `200` with an empty array.
- `PATCH /api/v1/bookings/:id/cancel` (authenticated booking owner): rejects missing bookings (`404`), another user's booking (`403`), already-cancelled bookings (`409`), and events that have started (`400`). Cancelling updates the booking and restores event seats in one transaction, returning the updated booking.

## Current structure

```text
src/
├── app.ts              # Express application, routes, and error handling
├── config/
│   └── index.ts        # Environment configuration
├── db/
│   └── index.ts        # PostgreSQL pool and schema initialization
├── middleware/
│   ├── auth.ts          # JWT authentication and role checks
│   ├── index.d.ts       # Express req.user type extension
│   ├── errorHandler.ts # Centralized error responses
│   └── validate.ts     # Zod request validation
├── module/
│   ├── auth/           # Signup and login routes, controllers, services, repository, and schemas
│   ├── event/          # Event create/list/detail/update/delete routes, controllers, services, repository, and validation
│   └── bookings/       # Booking creation, history, and cancellation routes, services, repository, and validation
└── server.ts           # Initializes the database and starts the server
```

## Planned assignment features

The remaining assignment work includes complete API documentation, deployment, and submission materials.
