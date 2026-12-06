# ADR 0013 — Roles stored and enforced in Convex

**Status:** Accepted  
**Date:** 2026-12-06  
**Builds on:** [0009](0009-convex-backend.md), [0011](0011-clerk-auth.md)

## Context

LendLoop needs two kinds of signed-in users: regular neighbors, and admins who can see every loan, take down any listing and mark a neighbor a Trusted Lender. Clerk owns identity (ADR 0011) and Convex owns the data and the functions that change it (ADR 0009). The role has to live in one of the two, and the rules it gates have to be enforced somewhere the client can't skip.

## Decision

Store the role on the Convex `users` row and enforce it in Convex functions.

- **Data:** `users.role` (`'admin' | 'user'`, validator `userRole` in `convex/schema.ts`; absent means `user`) and `users.trustedLender` (boolean; absent means `false`).
- **Who sets them:** only admin functions in `convex/admin.ts`.
  - `admin.setRole({ clerkUserId, role })` is an `internalMutation`: not callable from clients, run from the CLI or dashboard. It bootstraps the first admin: `npx convex run admin:setRole '{"clerkUserId":"user_…","role":"admin"}'`, after that user has signed in once so their row exists.
  - `admin.setTrustedLender({ userId, trusted })` is a public mutation guarded by `requireAdmin`.
  - Never from token claims or client arguments. `upsertCurrentUser` (run on every sign-in through `users.store`) never writes `role` or `trustedLender`, so a sign-in can't grant or clear them.
- **Enforcement:** in Convex functions. `requireCurrentUser` and `requireAdmin` in `convex/lib/auth.ts` load the caller's row from `ctx.auth`; `isAdmin(user)` reads the stored role. Listing rules are pure predicates in `convex/lib/permissions.ts` (`canEditTool`, `canRemoveTool`), used both by the mutations that enforce them and by the queries that report them.
- **UI:** reads server-computed flags only: `tools.get` → `canEdit` / `canRemove`, `users.me` → `isAdmin` / `trustedLender`. It never decides permissions from the role itself.
- **Scope of admin power:**
  - Admins can remove anyone's listing (`tools.remove`), even while it is on loan, but can't edit other people's listings (`tools.update` is owner only).
  - Loan decisions (`loans.approve`, `decline`, `markReturned`) stay owner only, admins included.

### Alternative considered

Clerk `publicMetadata.role`, exposed to Convex as a custom claim in the `convex` JWT template. Rejected:
- It needs JWT template configuration in every Clerk instance.
- A role change isn't seen until the user's token refreshes, so a revoked admin keeps access for a while.
- It splits the source of truth: the role would live in Clerk while the data it guards (tools, loans, users) lives in Convex.

## Consequences

**Easier**
- One source of truth, read in the same transaction as the data it guards. Role changes apply to the next function call.
- Rules are testable with `convex-test` and as pure functions (`convex/lib/permissions.test.ts`). Tests make an admin with `t.mutation(internal.admin.setRole, …)`.
- No Clerk configuration beyond the existing Convex integration.

**Harder**
- Roles aren't visible or editable in the Clerk Dashboard. They are managed with `npx convex run admin:setRole` or the Convex dashboard.
- The first admin must be bootstrapped by hand on each deployment, after they sign in once.
- Server Components and `proxy.ts` can't read the role from the Clerk session; anything that needs it asks Convex (`users.me`).
