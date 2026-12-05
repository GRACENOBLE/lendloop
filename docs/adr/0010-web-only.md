# ADR 0010 — Web-only for now

**Status:** Accepted  
**Date:** 2026-12-05  
**Supersedes:** [0005](0005-android-compose.md)

## Context

The template shipped an Android app (Kotlin + Jetpack Compose) alongside the web app. It talked to the Go backend over REST, which ADR 0009 removes.

## Decision

Remove the Android app. LendLoop is a single Next.js web app backed by Convex.

## Consequences

### Positive
- One codebase, one toolchain (Node + pnpm), one CI workflow.
- No REST layer to maintain for a second client.

### Negative / trade-offs
- No native mobile app. Mobile users get the web app.
- A future native app would start fresh. Convex has official clients for Swift, Kotlin and React Native, and the `fcmTokens` table already accepts `android` and `ios` tokens.
