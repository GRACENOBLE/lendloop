# ADR 0009 — Convex + TypeScript for the backend

> **Auth amended by [ADR 0011](0011-clerk-auth.md):** Convex now verifies Clerk tokens instead of Firebase ID tokens.

**Status:** Accepted  
**Date:** 2026-12-05  
**Supersedes:** [0001](0001-go-gin-backend.md), [0002](0002-postgresql-goose.md), [0006](0006-redis-asynq.md), [0007](0007-testcontainers.md), [0008](0008-cloudflare-r2.md)  
**Amends:** [0004](0004-firebase-auth.md)

## Context

LendLoop started from a fullstack template with a Go + Gin API, PostgreSQL with goose migrations, Redis + Asynq, Cloudflare R2 and a Prometheus/Grafana stack. Running it locally needed Go, Docker and several services, and every feature crossed a language boundary between the Go API and the TypeScript web app.

## Decision

Replace the Go backend with **Convex**, written in **TypeScript**, inside the web app's `convex/` directory.

| Was | Now |
|---|---|
| Gin HTTP handlers | Convex queries, mutations and actions |
| PostgreSQL + goose migrations | Convex database; schema in `convex/schema.ts` |
| Cloudflare R2 presigned uploads | Convex file storage |
| WebSocket hub | Reactive Convex queries |
| Redis + Asynq jobs | Convex scheduler and cron jobs, when needed |
| Firebase Admin token check in Go middleware | Convex `customJwt` provider verifying Firebase ID tokens |
| Testcontainers integration tests | `convex-test` against an in-memory backend |

Firebase Auth stays the identity provider (ADR 0004). The browser passes its Firebase ID token to Convex, which verifies it against Google's public keys.

## Consequences

### Positive
- One language and one type system from database to UI. The client imports generated `api` types, so a renamed field fails the build.
- Queries are reactive; live updates need no polling or WebSocket code.
- No local database, Redis or Docker; `pnpm dev:convex` runs everything.
- The web app now sends a verifiable token. The old `X-User-Id` workaround from ADR 0004 is gone.

### Negative / trade-offs
- The data layer is tied to Convex's hosted platform and its pricing; moving off it means rewriting functions and migrating data.
- Convex's document model has no SQL joins or ad-hoc SQL. Reporting queries need indexes planned up front, or an export.
- Mailjet email, IP geolocation, Prometheus metrics and pprof from the Go backend were not ported. Rebuild them as Convex actions or platform integrations when needed.
- Server Components can't call Convex as the user, because the NextAuth session doesn't hold the Firebase ID token. User data is read in Client Components.
