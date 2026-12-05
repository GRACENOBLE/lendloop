---
topic: roles
last_verified: 2026-12-06
sources:
  - convex/schema.ts
  - convex/lib/auth.ts
  - convex/users.ts
  - convex/tools.ts
  - convex/loans.ts
  - features/admin/
  - features/lending/components/ListingActions.tsx
  - features/lending/components/EditListing.tsx
  - features/lending/components/ListingForm.tsx
  - features/lending/components/MyRequests.tsx
  - features/lending/components/Badges.tsx
  - components/layout/AppSidebar.tsx
  - components/layout/HeaderCrumbs.tsx
  - app/(dashboard)/admin/
  - app/(dashboard)/listings/[toolId]/edit/
  - proxy.ts
---

# Roles and permissions

LendLoop has two roles. Every rule below is enforced in the Convex function that does the work. The UI hides what a user can't do, but that is a courtesy; a client calling a function directly gets the same answer. Why roles live in Convex rather than Clerk: [ADR 0013](adr/0013-roles-in-convex.md).

| Role | Can |
|---|---|
| `user` (everyone, by default) | Create listings; edit and remove **their own** listings; borrow other people's tools; act only on requests for **their own tools** (approve, decline, mark returned) or **their own borrowing** (withdraw a pending request) |
| `admin` | Everything a user can, plus: remove **any** listing, view **all** loans, and mark a lender as **Trusted Lender** |

An admin gets no extra power over other people's loans: they can't approve, decline, return or withdraw them. They can't edit other people's listings either, only remove them.

## Where the role is stored

`users.role` (`v.optional(role)`, `'admin' | 'user'`; the `role` validator is exported from `convex/schema.ts`). A missing role means `user`, so existing rows needed no migration. `users.trustedLender` (`v.optional(v.boolean())`) is the Trusted Lender mark.

Nothing a client can call sets `role`: `users.store` and `users.updateMe` patch only the token claims and the name, so the role survives every sign-in.

### Making someone an admin

They must have signed in once, so their `users` row exists. Then, from the CLI or the Convex dashboard (Functions → `users:setRole`):

```bash
npx convex run users:setRole '{"email":"you@example.com","role":"admin"}'
npx convex run users:setRole '{"email":"you@example.com","role":"user"}'   # take it away
```

`users.setRole` is an `internalMutation`, not callable from clients. It finds the user through the `by_email` index and throws `not_found` when nobody has that email, or `conflict` when several rows share it. Use `--prod` to change a production deployment.

## Checking the role in functions (`convex/lib/auth.ts`)

| Helper | Use |
|---|---|
| `roleOf(user)` | The user's role; `'user'` for a row without one and for `null` |
| `isAdmin(user)` | `roleOf(user) === 'admin'` |
| `requireUser(ctx)` | Mutations: creates or refreshes the caller's row (`upsertCurrentUser`) and returns the document, so the function can read its role. `unauthorized` when signed out |
| `requireAdmin(ctx)` | Queries and mutations: the caller's row if they are an admin. `unauthorized` when signed out, `forbidden` (`only an admin can do this`) otherwise |

The caller is always `ctx.auth`'s verified token, never an argument. A function that takes a user id (`setTrustedLender`) takes it as the *target*, after `requireAdmin` has checked the caller.

## Rules by function

| Function | Who | Otherwise |
|---|---|---|
| `tools.create` | any signed-in user; the owner is the caller | `unauthorized` |
| `tools.update({ toolId, name, category, condition, description, imageId? })` | the owner only, admins included | `forbidden`: only the owner can edit this listing |
| `tools.remove({ toolId })` | the owner, unless the tool is on loan; any admin, on loan or not | `forbidden`: only the owner or an admin can remove this listing; `conflict` for the owner while on loan |
| `loans.request` | any signed-in user but the tool's owner | `forbidden` |
| `loans.approve` / `decline` / `markReturned` | the tool's owner only, admins included | `forbidden` |
| `loans.cancel({ loanId })` | the borrower only, admins included, while `pending` | `forbidden`; `conflict` once decided |
| `loans.all({ status? })` | admins | `forbidden` |
| `users.lenders` | admins | `forbidden` |
| `users.setTrustedLender({ userId, trusted })` | admins | `forbidden`; `not_found` for a deleted user |
| `users.setRole({ email, role })` | internal only (CLI, dashboard) | not exposed |

Every function above throws `unauthorized` when signed out, and `not_found` for a missing tool or request. Each rule has a `convex-test` case for the caller who is refused, as well as the one who is allowed (`convex/users.test.ts`, `tools.test.ts`, `loans.test.ts`).

### What the role changes in the data

- `users.me` adds `role` and `trustedLender`, for the UI.
- `tools.get` (`ToolDetail`) adds `canRemove` (the owner or an admin) and `ownerTrusted`. `isMine` alone means the caller may edit.
- `loans.all` returns `AdminLoan[]`: every loan, newest first (at most 200), or one `status` through the `by_status` index, with `toolName` (`null` once the tool is removed), `ownerName` and `borrowerName`.
- `users.lenders` returns `Lender[]`: users with at least one listing, and anyone already trusted, most listings first (reads at most 500 users).

### Removing a listing

`tools.remove` deletes the tool and everything that points at it: its loans and requests (`by_tool_and_status` with only `toolId`), its bookmarks (`bookmarks.by_tool`) and its photo file. An owner can't remove a tool while it is on loan, since the borrower still has it; an admin can, for moderation.

A photo belongs to one tool: `tools.create` and `tools.update` refuse an `imageId` another tool already uses (`invalid_argument`, `image is in use by another listing`, through the `tools.by_image` index). Otherwise removing one listing, or changing its photo, would delete the file under another.

## UI

| Where | What | Shown to |
|---|---|---|
| Tool page (`ToolDetailView` → `ListingActions`) | **Edit listing** (to `/listings/<id>/edit`) | the owner (`isMine`) |
| Tool page (`ListingActions`) | **Remove listing**, after an `AlertDialog`; to an admin it names the owner. Then `/listings` for the owner, `/tools` for an admin | `canRemove` |
| Tool page | **Trusted Lender** badge (`TrustedLenderBadge` in `Badges.tsx`) beside "Lent by …" | everyone, when `ownerTrusted` |
| `/listings/<id>/edit` (`EditListing` → `ListingForm`) | The listing form, filled in. Anyone else, an admin included, gets "Only its owner can edit this listing" | the owner |
| `/requests` (`MyRequests`) | **Withdraw** on pending requests (`loans.cancel`) | the borrower |
| Sidebar `Admin` group (`AppSidebar`) | All loans (`/admin/loans`), Lenders (`/admin/lenders`) | admins (`useRole()`), not while it loads |
| `/admin/loans` (`AllLoans`) | Every loan, with a status filter (`Select`: all, or one status) | admins |
| `/admin/lenders` (`Lenders`) | Each lender with avatar, email and listing count, and a **Trusted Lender** `Switch` | admins |

- `useRole()` (`features/admin/hooks/useRole.ts`) reads `users.me` through `useSignedInQuery`: `undefined` while loading, `'user'` when signed out.
- `AdminOnly` (`features/admin/components/AdminOnly.tsx`) wraps the admin pages' content: a skeleton while the role loads, "This page is for admins." with a link to the board for anyone else, the children for admins. So `loans.all` and `users.lenders` are never called by non-admins, whose calls would throw.
- `/admin` redirects to `/admin/loans`. `proxy.ts` protects `/admin(.*)` like the other signed-in routes, so a signed-out visitor is sent to sign in first.
- On the admin pages the top bar shows a breadcrumb (Admin › All loans) instead of the search (`CRUMB_PAGES` in `HeaderCrumbs.tsx` includes `/admin`).

## Testing

- Convex: make a test user an admin with `t.mutation(internal.users.setRole, { email, role: 'admin' })` after their row exists (`asBob.mutation(api.users.store, {})`).
- Components: mock `@/features/admin/hooks/useRole` (`AppSidebar.test.tsx`, `AdminOnly.test.tsx`), or `convex/react` for `users:me` (`useRole.test.ts`).
- `e2e/lending.spec.ts` checks that `/admin/loans` and `/admin/lenders` ask for sign-in.
