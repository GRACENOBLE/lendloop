import type { init } from "@sentry/nextjs";

type SentryOptions = NonNullable<Parameters<typeof init>[0]>;

/** Header and query-parameter names that can carry a visitor's IP address or user name. */
const NETWORK_IDENTITY_KEYS = ["forwarded", "-ip", "remote-", "via", "-user"];

/**
 * Options shared by the browser, Node.js and edge `Sentry.init` calls.
 *
 * Errors only: tracing, logs and Session Replay are off. `dataCollection` keeps the SDK's
 * v10 defaults, because from v11 an unset `dataCollection` sends user details, cookies and
 * request bodies. The privacy policy (`app/privacy/page.tsx`) lists what Sentry receives:
 * widen this only together with that list.
 *
 * With no `NEXT_PUBLIC_SENTRY_DSN`, `dsn` is undefined and Sentry sends nothing.
 */
export function sentryOptions() {
  return {
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: {
        request: { deny: NETWORK_IDENTITY_KEYS },
        response: { deny: NETWORK_IDENTITY_KEYS },
      },
      httpBodies: [],
      urlQueryParams: { deny: NETWORK_IDENTITY_KEYS },
      genAI: { inputs: false, outputs: false },
      databaseQueryData: false,
      graphQL: { document: false, variables: false },
    },
  } satisfies SentryOptions;
}
