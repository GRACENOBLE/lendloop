---
topic: observability
last_verified: 2026-12-08
sources:
  - instrumentation.ts
  - instrumentation-client.ts
  - sentry.server.config.ts
  - sentry.edge.config.ts
  - lib/sentry.ts
  - app/error.tsx
  - app/global-error.tsx
  - app/privacy/page.tsx
  - next.config.ts
  - .env.example
---

# Observability

Web errors go to Sentry: project **`lendloop`** in the **`asiimwe-noble`** organization (`https://asiimwe-noble.sentry.io/issues/?project=lendloop`). Convex functions are not instrumented; their errors are in the Convex dashboard → Logs (see [RUNBOOK.md](../RUNBOOK.md#monitoring)).

## Sentry SDK

| Package | Version |
|---|---|
| `@sentry/nextjs` | 11.23.0 |

Only **error monitoring** is on. Tracing, logs and Session Replay are off: no `tracesSampleRate`, no `replayIntegration`, no `enableLogs`. Turning one on means adding its option in `lib/sentry.ts` (or the integration in `instrumentation-client.ts`) and widening the privacy policy entry (below).

## Where Sentry starts

| File | Runtime | Loaded by |
|---|---|---|
| `instrumentation-client.ts` | Browser | Next.js, before the app becomes interactive |
| `sentry.server.config.ts` | Node.js (Server Components, Route Handlers, Server Actions) | `register()` in `instrumentation.ts` when `NEXT_RUNTIME === "nodejs"` |
| `sentry.edge.config.ts` | Edge (`proxy.ts`, edge routes) | `register()` in `instrumentation.ts` when `NEXT_RUNTIME === "edge"` |

All three call `Sentry.init(sentryOptions())`. `sentryOptions()` in `lib/sentry.ts` is the one place the options live.

Errors reach Sentry from:
- **Server:** `instrumentation.ts` exports `onRequestError = Sentry.captureRequestError`, so Next.js reports errors thrown in Server Components, Route Handlers, Server Actions and the proxy.
- **Browser:** the SDK's global handlers catch uncaught errors and unhandled rejections.
- **Error boundaries:** `app/error.tsx` and `app/global-error.tsx` call `Sentry.captureException(error)` in a `useEffect`, since an error a boundary catches is not uncaught.

## What Sentry receives

From SDK v11, an unset `dataCollection` sends user details, cookies, request and response bodies and database query data. `lib/sentry.ts` sets the v10 baseline explicitly instead:

| Category | Setting |
|---|---|
| `userInfo` (user id, email, IP address) | off |
| `cookies` | off |
| `httpHeaders`, `urlQueryParams` | sent, minus names that carry an IP or user (`forwarded`, `-ip`, `remote-`, `via`, `-user`) |
| `httpBodies` | none |
| `genAI`, `databaseQueryData`, `graphQL` | off |

The SDK also replaces values whose key looks secret (`auth`, `token`, `password`, …) with `[Filtered]`.

The privacy policy (`app/privacy/page.tsx`, section `service-providers`) lists Sentry and what it receives: what failed, the page or request, browser and device type; not name, email or IP address. **Change both together:** widening `dataCollection` or turning on tracing, logs or replay needs the policy entry updated, and `LEGAL.lastUpdated` in `lib/legal.ts`.

## Environment variables

| Variable | Where | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SENTRY_DSN` | `.env.local`; Vercel | Where errors are sent. Unset → `dsn` is undefined and Sentry sends nothing. Public by design (it is inlined in the browser bundle). |
| `SENTRY_AUTH_TOKEN` | Vercel (Production) only | Build-time source-map upload. Secret: never commit it. |

Read the DSN with the Sentry CLI: `sentry dsn list asiimwe-noble/lendloop`.

## next.config.ts — withSentryConfig

```ts
import { withSentryConfig } from "@sentry/nextjs/config";

export default withSentryConfig(nextConfig, {
  org: "asiimwe-noble",
  project: "lendloop",
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  widenClientFileUpload: true,
  sourcemaps: { delete: true },
  bundleSizeOptimizations: { excludeDebugStatements: true },
});
```

- In v11, `withSentryConfig` is imported from `@sentry/nextjs/config`, not the package root.
- `authToken` — with `SENTRY_AUTH_TOKEN` set, the build uploads source maps so production stack traces show the original source. Without it (local builds, CI) the build skips the upload.
- `silent: !process.env.CI` — upload logs print only in CI.
- `widenClientFileUpload` — uploads maps for more of the client chunks, for more readable frames.
- `sourcemaps.delete` — removes client source maps from the build output after upload, so they are never served.
- `bundleSizeOptimizations.excludeDebugStatements` — strips the SDK's debug logging from the bundle.

## Testing

`__tests__/sentry.test.ts` mocks `@sentry/nextjs` and checks that each runtime file calls `init` with the shared options, that `register()` loads the config for its runtime only, that `onRequestError` is `captureRequestError`, and that `sentryOptions()` keeps personal data off. `app/__tests__/error.test.tsx` checks both error boundaries report to Sentry.

To check end to end, run `pnpm dev` with the DSN set, make a page throw, and look for the issue: `sentry issue list asiimwe-noble/lendloop --period 1h`.
