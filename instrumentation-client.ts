import * as Sentry from "@sentry/nextjs";
import posthog from "posthog-js";
import { sentryOptions } from "@/lib/sentry";

// Browser: Next.js runs this file before the app becomes interactive.
Sentry.init(sentryOptions());

const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN?.trim();

if (token) {
  posthog.init(token, {
    api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST,
    defaults: "2026-08-30",
    // Errors go to Sentry; PostHog is for product analytics only.
    capture_exceptions: false,
    // No location from the IP address: the privacy policy says we don't collect it.
    // before_send runs on every event as it is sent, so posthog.reset() can't clear this
    // the way it clears properties set with register().
    before_send: (event) =>
      ({ ...event, properties: { ...event.properties, $geoip_disable: true } }),
    debug: process.env.NODE_ENV === "development",
  });
} else if (process.env.NODE_ENV === "development") {
  console.error(
    "NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN is configured"
  );
}
