# EventHive - Event and Ticket Booking API

EventHive is a TypeScript and Express backend for a community event and ticket booking platform. It is being developed to meet the requirements in the Assignment 2 specification.

## Project status

The project has the Express and PostgreSQL foundation, shared validation and error handling, and user registration. Login, event management, and ticket booking are not implemented yet.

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
   ```

   Replace the database URL with your PostgreSQL connection string. Keep `.env` local; it is excluded by `.gitignore`.

3. Start the development server:

   ```bash
   npm run dev
   ```

   The server initializes the database schema before listening for requests.

4. Open `http://localhost:5000/` to verify the server responds.

## Tests

Run the signup API tests with:

```bash
npm test
```

These tests exercise the HTTP route and stub the repository, so they do not need a database.

## Implemented API

### User registration

- `POST /api/v1/auth/signup` (public)
- Required body fields: `name`, `email`, and `password`
- Optional `role`: `attendee` or `organizer`; defaults to `attendee`
- Success: `201` with the created user's public fields (never the password)
- Errors: `400` for invalid input and `409` when the email is already registered

## Current structure

```text
src/
├── app.ts              # Express application, routes, and error handling
├── config/
│   └── index.ts        # Environment configuration
├── db/
│   └── index.ts        # PostgreSQL pool and schema initialization
├── middleware/
│   ├── errorHandler.ts # Centralized error responses
│   └── validate.ts     # Zod request validation
├── module/
│   └── auth/           # Signup route, controller, service, repository, and schema
└── server.ts           # Initializes the database and starts the server
```

## Planned assignment features

The completed API is intended to provide user registration and login, public event browsing and organizer event management, and authenticated ticket booking and cancellation. The final API documentation will be added here as those features are implemented.
