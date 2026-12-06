# Architecture Decision Records

This directory captures significant architectural decisions made in LendLoop. Each record documents the context, decision, and trade-offs at the time the choice was made.

## Format

Each ADR follows this structure:

- **Status** — Accepted / Deprecated / Superseded by [NNNN]
- **Date** — When the decision was recorded
- **Context** — The forces at play that drove a decision
- **Decision** — What was chosen and why
- **Consequences** — What becomes easier, what becomes harder

## Index

| # | Title | Status |
|---|---|---|
| [0001](0001-go-gin-backend.md) | Go 1.25 + Gin for the backend API | Superseded by 0009 |
| [0002](0002-postgresql-goose.md) | PostgreSQL 16 + goose migrations | Superseded by 0009 |
| [0003](0003-nextjs-app-router.md) | Next.js 16 App Router + React 19 | Accepted |
| [0004](0004-firebase-auth.md) | Firebase Authentication (cross-platform) | Superseded by 0011 |
| [0005](0005-android-compose.md) | Android + Kotlin + Jetpack Compose + Material3 | Superseded by 0010 |
| [0006](0006-redis-asynq.md) | Redis + Asynq for background jobs and event streaming | Superseded by 0009 |
| [0007](0007-testcontainers.md) | Testcontainers for backend integration tests | Superseded by 0009 |
| [0008](0008-cloudflare-r2.md) | Cloudflare R2 for object storage | Superseded by 0009 |
| [0009](0009-convex-backend.md) | Convex + TypeScript for the backend | Accepted, amended by 0011 |
| [0010](0010-web-only.md) | Web-only for now | Accepted |
| [0011](0011-clerk-auth.md) | Clerk for authentication | Accepted, prebuilt sign-in/sign-up superseded by 0014 |
| [0012](0012-n8n-on-railway.md) | Self-hosted n8n on Railway for workflow automation | Accepted |
| [0013](0013-roles-in-convex.md) | Roles stored and enforced in Convex | Accepted |
| [0014](0014-custom-auth-forms.md) | Custom sign-in and sign-up forms on Clerk's hooks | Accepted |
| [0015](0015-signed-n8n-integration.md) | Signed HTTP between Convex and n8n, with an outbox and idempotent write-backs | Accepted |

## Adding a new ADR

1. Copy the next sequential number.
2. Create `NNNN-short-title.md` in this directory.
3. Add a row to the index table above.
4. Set **Status: Accepted** when the team aligns on the decision.
