# ADR 0013 — Roles stored and checked in Convex

**Status:** Accepted  
**Date:** 2026-12-06

## Context

LendLoop needs two roles: `user` (everyone) and `admin`, who can remove any listing, view all loans and mark lenders as trusted. The rules must hold for any client that calls the Convex functions directly, not only for the app's UI.

Two places could hold the role:

1. **Clerk** `publicMetadata.role`, added to the session token through the `convex` JWT template, and read in Convex from `ctx.auth.getUserIdentity()`.
2. **Convex**, as a field on the `users` row the app already keeps for each Clerk user.

## Decision

Store the role in Convex: `users.role` (`'admin' | 'user'`, missing means `user`), with `users.trustedLender` beside it.

- Functions check it with `requireAdmin` / `isAdmin` in `convex/lib/auth.ts`, reading the caller's row by their verified Clerk user id. The role is never taken from arguments.
- Only `users.setRole`, an internal mutation, changes it: run from the CLI or the Convex dashboard. No public function writes `role`.
- The UI reads the role from `users.me` to hide controls, and the functions check again.

## Consequences

**Easier**
- One source of truth, next to the data it guards, read in the same transaction as the check. A change takes effect on the next call; a Clerk claim would last until the session token refreshes.
- No JWT template change, and the role is testable with `convex-test` (`internal.users.setRole`) without minting tokens.
- Granting access needs Convex deployment access, which is already the admin boundary for this app.

**Harder**
- There is no admin UI for granting roles; it is a CLI or dashboard step.
- The user must sign in once before they can be made an admin (their row must exist).
- Next.js server code can't read the role from the Clerk session; it has to ask Convex. The admin pages therefore gate on the client (`AdminOnly`), which is safe because the queries they call refuse non-admins.
