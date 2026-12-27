# Vercel Web Analytics Integration

This project has been configured with Vercel Web Analytics to track custom server-side events.

## Installation

The `@vercel/analytics` package has been installed and configured for server-side event tracking.

## Usage

### Tracking Custom Events

The project includes a utility function for tracking custom events from the server-side:

```typescript
import { trackEvent } from "./utils/analytics";

// Track an event
await trackEvent("event_name", {
  property1: "value1",
  property2: 123,
});
```

### Events Currently Tracked

The following events are automatically tracked in the application:

1. **User Signup** (`user_signup`)
   - Triggered when a new user registers
   - Properties: `email`, `timestamp`

2. **User Login** (`user_login`)
   - Triggered when a user logs in
   - Properties: `email`, `timestamp`

3. **Event Created** (`event_created`)
   - Triggered when a new event is created
   - Properties: `userId`, `eventName`, `eventDate`

4. **Event Deleted** (`event_deleted`)
   - Triggered when an event is deleted
   - Properties: `userId`, `eventId`

5. **Event Booked** (`event_booked`)
   - Triggered when a user books tickets for an event
   - Properties: `userId`, `eventId`, `tickets`

6. **Booking Cancelled** (`booking_cancelled`)
   - Triggered when a user cancels a booking
   - Properties: `userId`, `bookingId`

## Viewing Analytics

To view the analytics data:

1. Go to your Vercel project dashboard
2. Navigate to the Analytics tab
3. Enable Web Analytics if not already enabled
4. After deployment, custom events will appear in the analytics dashboard

## Important Notes

- Analytics tracking is designed to fail gracefully - if tracking fails, it will log an error but won't break the application
- Server-side tracking requires the application to be deployed on Vercel
- If your project has Deployment Protection enabled, you may need to set up a Protection Bypass for Automation secret

## Adding More Events

To track additional events in your application:

1. Import the `trackEvent` utility:
   ```typescript
   import { trackEvent } from "../../utils/analytics";
   ```

2. Call the function where you want to track an event:
   ```typescript
   await trackEvent("custom_event_name", {
     customProperty: "value",
   });
   ```

## Documentation

For more information, refer to the official Vercel Analytics documentation:
- [Quickstart Guide](https://vercel.com/docs/analytics/quickstart)
- [Custom Events](https://vercel.com/docs/analytics/custom-events)
- [Package Reference](https://vercel.com/docs/analytics/package)
