# EventHive - Event and Ticket Booking API

EventHive is a TypeScript and Express backend for a community event and ticket booking platform. It is being developed to meet the requirements in the Assignment 2 specification.

## Project status

The project currently has the Express server foundation, environment-based port configuration, and a `GET /` route for local verification. Authentication, event management, and booking endpoints are not implemented yet.

## Requirements

- Node.js 22.x or 24.x
- npm

## Run locally

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a `.env` file in the project root and set the server port:

   ```env
   PORT=5000
   ```

   Keep `.env` local; it is excluded by `.gitignore`.

3. Start the development server:

   ```bash
   npm run dev
   ```

4. Open `http://localhost:5000/` to verify the server responds.

## Current structure

```text
src/
├── app.ts              # Express application and verification route
├── config/
│   └── index.ts        # Environment configuration
└── server.ts           # Starts the HTTP server
```

## Planned assignment features

The completed API is intended to provide user registration and login, public event browsing and organizer event management, and authenticated ticket booking and cancellation. The final API documentation will be added here as those features are implemented.
