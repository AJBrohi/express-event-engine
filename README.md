# EventHive - Event and Ticket Booking API

EventHive is a TypeScript and Express backend for a community event and ticket booking platform. It is being developed to meet the requirements in the Assignment 2 specification.

## Project status

The project currently has the Express server foundation, PostgreSQL connection pool and schema initialization, environment-based configuration, shared application errors, request validation middleware, centralized error handling, and a `GET /` route for local verification. Authentication, event management, and booking endpoints are not implemented yet.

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

## Current structure

```text
src/
├── app.ts              # Express application and verification route
├── config/
│   └── index.ts        # Environment configuration
├── db/
│   └── index.ts        # PostgreSQL pool and schema initialization
├── errors/
│   └── AppError.ts     # Status-coded application error
├── middleware/
│   ├── errorHandler.ts # Centralized Express error handling
│   └── validate.ts     # Zod body, query, and path validation
└── server.ts           # Initializes the database and starts the server
```

## Planned assignment features

The completed API is intended to provide user registration and login, public event browsing and organizer event management, and authenticated ticket booking and cancellation. The final API documentation will be added here as those features are implemented.
