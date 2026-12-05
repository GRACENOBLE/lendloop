---
topic: convex
last_verified: 2026-12-06
sources:
  - convex/schema.ts
  - convex/auth.config.ts
  - convex/lib/auth.ts
  - convex/lib/lending.ts
  - convex/users.ts
  - convex/notifications.ts
  - convex/files.ts
  - convex/tools.ts
  - convex/loans.ts
  - convex/seed.ts
  - convex/seedImages.ts
  - convex/test.setup.ts
  - lib/convex/ConvexClientProvider.tsx
---

# Convex (backend)

Convex is LendLoop's database and API. Functions live in `convex/`, run on the Convex deployment, and are called from the app with `convex/react`. `convex/_generated/` is produced by the Convex CLI and committed; never edit it by hand.

## Running it

```bash
pnpm dev:convex   # watches convex/, pushes on save, regenerates convex/_generated
```

The first run asks you to log in and pick or create a project, then writes `CONVEX_DEPLOYMENT` and `NEXT_PUBLIC_CONVEX_URL` to `.env.local`. To try it without an account, run `CONVEX_AGENT_MODE=anonymous pnpm dev:convex` for a local deployment.

Deployment environment variables are set with the CLI, not `.env.local`:

```bash
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://<your-app>.clerk.accounts.dev
```

## Auth

Users sign in with Clerk (see [auth.md](auth.md)). `convex/auth.config.ts` trusts tokens issued by the Clerk Frontend API in `CLERK_JWT_ISSUER_DOMAIN` with audience `convex`, so Convex verifies Clerk tokens itself. In the Clerk Dashboard, activate the Convex integration (or create a JWT template named `convex`). Until `CLERK_JWT_ISSUER_DOMAIN` is set on a deployment, pushing to it fails.

On the client, `ConvexClientProvider` (`lib/convex/ConvexClientProvider.tsx`, mounted in `app/providers.tsx`):
- wraps the app in `ConvexProviderWithClerk` with Clerk's `useAuth`, which hands Convex a fresh Clerk token whenever it asks;
- calls `users.store` each time the user authenticates, so a `users` row exists for them.

In functions, use the helpers in `convex/lib/auth.ts`:

| Helper | Use |
|---|---|
| `requireIdentity(ctx)` | Throws a `ConvexError` with code `unauthorized` when signed out |
| `getCurrentUser(ctx)` | The caller's `users` row, or `null` |
| `upsertCurrentUser(ctx, name?)` | Create or refresh the caller's row from token claims; returns its id |
| `requireUser(ctx)` | Mutations: `upsertCurrentUser`, then the row itself, to read its role |
| `requireAdmin(ctx)` | The caller's row if they are an admin; `unauthorized` when signed out, `forbidden` otherwise |
| `roleOf(user)`, `isAdmin(user)` | The role (`'user'` when unset or for `null`), and whether it is `'admin'` |

The Clerk user id (`user_…`) is `identity.subject`. Roles (`users.role`) are stored and checked in Convex, never taken from arguments; see [roles.md](roles.md) for who may do what and how to make someone an admin.

## Schema (`convex/schema.ts`)

| Table | Fields | Indexes |
|---|---|---|
| `users` | `clerkUserId`, `name`, `email?`, `photoUrl?`, `role?` (`role`: `admin` \| `user`; unset means `user`), `trustedLender?` | `by_clerk_user_id`, `by_email` |
| `fcmTokens` | `userId`, `token`, `platform` (`android` \| `ios` \| `web`) | `by_token`, `by_user` |
| `tools` | `ownerId`, `name`, `category` (`toolCategory`), `condition` (`toolCondition`), `description`, `imageId?` (`_storage`) | `by_owner`, `by_category`, `by_image`; search index `search_name` (`name`, filter on `category`) |
| `loans` | `toolId`, `ownerId` (denormalized from the tool), `borrowerId`, `startDate`, `endDate` (`YYYY-MM-DD`), `status` (`loanStatus`), `decidedAt?`, `returnedAt?` | `by_tool_and_status`, `by_borrower`, `by_owner`, `by_status` |
| `bookmarks` | `userId`, `toolId` | `by_user`, `by_user_and_tool`, `by_tool` |

`schema.ts` also exports the shared validators `platform`, `role`, `toolCategory`, `toolCondition` and `loanStatus`; functions use them in `args`, and modules derive TS types with `Infer<typeof …>`. See [lending.md](lending.md) for the tools/loans domain.

Index names are snake_case `by_<field>` (`by_clerk_user_id`, `by_token`, `by_user`). Name a multi-field index `by_<field>_and_<field>` after its fields in order, e.g. `loans.by_tool_and_status` (`['toolId', 'status']`), queried as `.withIndex('by_tool_and_status', (q) => q.eq('toolId', id).eq('status', 'approved'))`. Name a full-text search index `search_<field>` after its search field, e.g. `tools.search_name`, queried as `.withSearchIndex('search_name', (q) => q.search('name', term).eq('category', category))`; results come in relevance order, so `.order()` does not apply.

Change the schema by editing `schema.ts`. `convex dev` applies it on push and rejects changes that existing documents don't match.

## Functions

| Module | Function | Kind | Auth |
|---|---|---|---|
| `users` | `me` | query | optional (returns `null` when signed out) |
| `users` | `store`, `updateMe({ name })`, `deleteMe` | mutation | required |
| `users` | `lenders` | query | admin only |
| `users` | `setTrustedLender({ userId, trusted })` | mutation | admin only |
| `users` | `setRole({ email, role })` | internal mutation | not callable from clients; run from the CLI or dashboard |
| `notifications` | `registerFcmToken({ token, platform })` | mutation | required |
| `files` | `generateUploadUrl` | mutation | required |
| `files` | `getUrl({ storageId })` | query | none |
| `tools` | `listPublic({ categories?, search? })`, `publicCategoryCounts` | query | none (no owner details; counts only) |
| `tools` | `list({ categories?, search? })`, `suggest({ search, categories? })`, `get({ toolId })`, `myListings` | query | optional (`[]` / `null` when signed out) |
| `tools` | `create({ name, category, condition, description, imageId? })` | mutation | required |
| `tools` | `update({ toolId, name, category, condition, description, imageId? })` | mutation | required; owner only |
| `tools` | `remove({ toolId })` | mutation | required; owner (not while on loan) or admin |
| `loans` | `myRequests`, `incoming` | query | optional (`[]` when signed out) |
| `loans` | `request({ toolId, startDate, endDate })` | mutation | required; not the tool's owner |
| `loans` | `approve({ loanId })`, `decline({ loanId })`, `markReturned({ loanId })` | mutation | required; tool owner only |
| `loans` | `cancel({ loanId })` | mutation | required; borrower only, while pending |
| `loans` | `all({ status? })` | query | admin only |
| `bookmarks` | `myBookmarkIds`, `myBookmarks` | query | optional (`[]` when signed out) |
| `bookmarks` | `add({ toolId })`, `remove({ toolId })` | mutation | required |
| `seed` | `seed` | internal mutation | not callable from clients |
| `seed` | `toolsNeedingPhotos` | internal query | not callable from clients |
| `seed` | `setToolImage({ toolId, storageId })` | internal mutation | not callable from clients |
| `seed` | `seedPhotos` | internal action | not callable from clients |

See [storage.md](storage.md) and [fcm.md](fcm.md) for the upload and push-token flows, and [lending.md](lending.md) for tools and loans.

Shared lending helpers live in `convex/lib/lending.ts`: `toolAvailability`, `toolImageUrl`, `userName`, `parseIsoDate`, `validateLoanDates`, `MAX_LOAN_DAYS`. `parseIsoDate` and `MAX_LOAN_DAYS` are also imported by the client (`features/lending/dates.ts`).

## Errors

Throw `ConvexError({ code, message })` for failures the client should handle. Codes in use:

| Code | Where |
|---|---|
| `unauthorized` | `requireIdentity` (and so `upsertCurrentUser`, `requireUser`, `requireAdmin`) when signed out |
| `invalid_argument` | `tools.create` / `tools.update` (name/description length, missing image, image used by another tool), `loans.request` (dates, via `validateLoanDates`) |
| `not_found` | `loans.request`, `bookmarks.add`, `tools.update` / `remove` (tool), `loans.approve`/`decline`/`markReturned`/`cancel` (request), `users.setTrustedLender` (user), `users.setRole` (email) |
| `forbidden` | borrowing your own tool; owner actions by a non-owner; editing or removing someone else's listing; withdrawing someone else's request; admin-only functions (`requireAdmin`) for non-admins |
| `conflict` | duplicate pending request, wrong loan status for the action, approving a tool already on loan, an owner removing a tool on loan, `users.setRole` matching several users |

The lending UI shows `data.message` through `errorMessage` in `features/lending/errors.ts` ([lending.md](lending.md#errors)).

## Database call style

`convex/tools.ts`, `convex/loans.ts`, `convex/lib/lending.ts` and their tests pass the table name to by-id calls:

```ts
const tool = await ctx.db.get('tools', toolId)
await ctx.db.patch('loans', loanId, { status: 'approved', decidedAt: Date.now() })
await ctx.db.delete('tools', toolId)
```

Older modules (`users.ts`, `notifications.ts`, `lib/auth.ts`) still use the id-only form (`ctx.db.patch(id, …)`, `ctx.db.delete(id)`); both forms work, and new modules use the table-name form. System tables are read with `ctx.db.system.get('_storage', id)`.

## Internal functions and seeding

`internalQuery` / `internalMutation` / `internalAction` are not exposed to clients; call them from other functions (`ctx.runMutation(internal.<module>.<fn>)`), the CLI, or the dashboard.

`convex/seed.ts` fills a dev database. Run in this order:

```bash
npx convex run seed:seed         # three users, twelve tools, two loans
npx convex run seed:seedPhotos   # photos for the seeded tools
```

`users:setRole` is internal too: `npx convex run users:setRole '{"email":"you@example.com","role":"admin"}'` makes a signed-in-once user an admin ([roles.md](roles.md#making-someone-an-admin)).

| Function | Kind | What it does |
|---|---|---|
| `seed` | `internalMutation` | Inserts the seed data. Idempotent: returns `{ skipped: true }` if the seed user `seed_amara` exists |
| `toolsNeedingPhotos` | `internalQuery` | Seed users' tools (`seed_*` Clerk ids) with no `imageId` that have an entry in `SEED_IMAGES`; never real users' tools |
| `setToolImage({ toolId, storageId })` | `internalMutation` | Sets `imageId` only on a seed user's tool that still has no photo and returns `true`; otherwise (tool gone, already has a photo, not a seed tool) deletes the stored file and returns `false` |
| `seedPhotos` | `internalAction` | For each tool from `toolsNeedingPhotos`, downloads its photo from `SEED_IMAGES` (`convex/seedImages.ts`, openly licensed Wikimedia Commons files), stores it, and attaches it. Returns `{ attached, skipped, failed }` (`failed` lists tool names) |

`seedPhotos` is the action pattern for third-party calls: the `fetch` happens in an `internalAction`, reads go through `ctx.runQuery(internal.seed.toolsNeedingPhotos)`, and writes go through `ctx.runMutation(internal.seed.setToolImage)`, since queries and mutations can't call `fetch`. Downloads send a `User-Agent` (Wikimedia refuses requests without one) and must return an `image/*` content type. One failed tool doesn't stop the rest; a stored file that isn't attached is deleted. Re-running fetches only tools that still have no photo.

Both are dev only: never run them against production. Details in [lending.md](lending.md#seeding-dev-only).

## Adding a function

1. Write the test first in `convex/<module>.test.ts` (see Testing).
2. Export a `query`, `mutation` or `action` from `convex/<module>.ts`, with `args` validators from `convex/values`.
3. Check auth with the helpers above. Read through indexes (`withIndex`) rather than `filter`.
4. Call it from a Client Component with `useQuery(api.<module>.<fn>, args)` or `useMutation(api.<module>.<fn>)`.

Queries and mutations are deterministic and can't call `fetch`. Use an `action` for third-party APIs and call queries or mutations from it with `ctx.runQuery` / `ctx.runMutation`.

## Testing

Functions are tested with [`convex-test`](https://docs.convex.dev/testing/convex-test), which runs them against an in-memory backend. Each test file starts with `// @vitest-environment edge-runtime`:

```ts
// @vitest-environment edge-runtime
import { convexTest } from 'convex-test'
import { api } from './_generated/api'
import schema from './schema'
import { modules } from './test.setup'

it('returns the profile for a signed-in user', async () => {
  const t = convexTest(schema, modules)
  const asAlice = t.withIdentity({ subject: 'uid-alice', name: 'Alice' })
  await asAlice.mutation(api.users.store, {})
  expect((await asAlice.query(api.users.me, {}))?.displayName).toBe('Alice')
})
```

- `t.withIdentity({...})` simulates a verified token; `subject` is the Clerk user id.
- `t.run(ctx => ...)` reads or seeds the database directly.
- Internal functions are called with `internal` instead of `api`: `t.mutation(internal.seed.seed, {})` (`convex/seed.test.ts`).
- Client code that uses `convex/react` is tested by mocking `useQuery` / `useMutation` with `vi.mock('convex/react', ...)`.
