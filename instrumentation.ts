import * as Sentry from "@sentry/nextjs";

/** Next.js calls this once per server runtime at startup. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");
    const { logPostHogLoggerInitialized } = await import("./lib/posthog-logs");
    logPostHogLoggerInitialized();
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config");
  }
}

// Reports errors from Server Components, Route Handlers, Server Actions and the proxy.
export const onRequestError = Sentry.captureRequestError;
