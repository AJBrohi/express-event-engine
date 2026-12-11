# EventHive - Event and Ticket Booking API

EventHive is a TypeScript and Express backend for a community event and ticket booking platform. It is being developed to meet the requirements in the Assignment 2 specification.

## Project status

The project has the Express and PostgreSQL foundation, shared validation and error handling, user registration, login, and JWT authentication middleware. Event management and ticket booking are not implemented yet.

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

Run the signup, login, and authentication middleware tests with:

```bash
npm test
```

These tests exercise the HTTP routes and middleware with repository stubs, so they do not need a live database.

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

The authentication middleware verifies signed, unexpired tokens, accepts either `Authorization: Bearer <token>` or `Authorization: <token>`, and attaches the current user's `id` and `role` to `req.user`. Protected event and booking routes will be added in later steps.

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
│   └── auth/           # Signup and login routes, controllers, services, repository, and schemas
└── server.ts           # Initializes the database and starts the server
```

## Planned assignment features

The completed API is intended to provide user registration and login, public event browsing and organizer event management, and authenticated ticket booking and cancellation. The final API documentation will be added here as those features are implemented.
