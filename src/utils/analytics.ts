import { track } from "@vercel/analytics/server";

/**
 * Track custom events from the server-side
 * @param eventName - Name of the event to track
 * @param properties - Optional properties to include with the event
 */
export const trackEvent = async (
  eventName: string,
  properties?: Record<string, string | number | boolean>,
): Promise<void> => {
  try {
    await track(eventName, properties);
  } catch (error) {
    // Log error but don't throw to prevent analytics from breaking the app
    console.error("Analytics tracking error:", error);
  }
};

export default trackEvent;
