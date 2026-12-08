---
topic: convex
last_verified: 2026-12-08
sources:
  - convex/schema.ts
  - convex/auth.config.ts
  - convex/lib/auth.ts
  - convex/lib/permissions.ts
  - convex/lib/lending.ts
  - convex/lib/signature.ts
  - convex/lib/automation.ts
  - convex/automation.ts
  - convex/http.ts
  - convex/users.ts
  - convex/notifications.ts
  - convex/files.ts
  - convex/crons.ts
  - convex/tools.ts
  - convex/loans.ts
  - convex/bookmarks.ts
  - convex/admin.ts
  - convex/seed.ts
  - convex/seedImages.ts
  - convex/demo.ts
  - convex/demoCatalog.ts
  - convex/lib/images.ts
  - convex/test.setup.ts
  - convex/admin.test.ts
  - convex/files.test.ts
  - convex/crons.test.ts
  - convex/automation.test.ts
  - convex/http.test.ts
  - convex/lib/signature.test.ts
  - convex/lib/permissions.test.ts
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

| Variable | Required | Read by | When unset |
|---|---|---|---|
| `CLERK_JWT_ISSUER_DOMAIN` | Yes | `auth.config.ts` | Pushing to the deployment fails |
| `N8N_LOAN_EVENTS_URL` | Production | `automation.deliverLoanEvent` | Nothing is sent: `console.error` and an immediate `failed` `request_notification`, no retries. On a deployment without n8n (dev, previews) every status change shows "Couldn't notify …"; expected |
| `N8N_WEBHOOK_SECRET` | Production | `automation.deliverLoanEvent` (signs events) | Same as above |
| `N8N_API_SECRET` | Production | `http.ts` (verifies `/automation/*` requests) | Every `/automation/*` request gets `500` (fail closed) |

The three `N8N_*` values and where each is mirrored in n8n: [automation.md](automation.md#secrets).

## Auth

Users sign in with Clerk (see [auth.md](auth.md)). `convex/auth.config.ts` trusts tokens issued by the Clerk Frontend API in `CLERK_JWT_ISSUER_DOMAIN` with audience `convex`, so Convex verifies Clerk tokens itself. In the Clerk Dashboard, activate the Convex integration and add the `name`, `email` and `picture` claims to the session token (see [auth.md](auth.md#setup)). Until `CLERK_JWT_ISSUER_DOMAIN` is set on a deployment, pushing to it fails.

On the client, `ConvexClientProvider` (`lib/convex/ConvexClientProvider.tsx`, mounted in `app/providers.tsx`):
- wraps the app in `ConvexProviderWithClerk` with Clerk's `useAuth`, which hands Convex a fresh Clerk token whenever it asks;
- calls `users.store` each time the user authenticates, so a `users` row exists for them.

In functions, use the helpers in `convex/lib/auth.ts`:

| Helper | Use |
|---|---|
| `requireIdentity(ctx)` | The verified identity; throws `ConvexError` code `unauthorized` when signed out |
| `getCurrentUser(ctx)` | The caller's `users` row, or `null` (signed out or not stored yet) |
| `requireCurrentUser(ctx)` | The caller's `users` row; throws `unauthorized` when signed out or not stored yet |
| `requireAdmin(ctx)` | The caller's `users` row if `role` is `admin`; throws `unauthorized` (as above) or `forbidden` |
| `isAdmin(user)` | Pure: `true` only when `user?.role === 'admin'`; `false` for `null` or no role |
| `upsertCurrentUser(ctx, name?)` | Create or refresh the caller's row from token claims (`clerkUserId`, `email`, `photoUrl`); returns its id. `name` is written when passed (`updateMe`); otherwise the token's name is stored on insert, falling back to the email and then `"User"`, and later replaces a stored fallback (`"User"` or the email), never a name the member chose. Never writes `role` or `trustedLender` |

The Clerk user id (`user_…`) is `identity.subject`.

## Roles and permissions

Roles live on the Convex `users` row, not in Clerk ([ADR 0013](adr/0013-roles-in-convex.md)):

- `users.role`: `'admin' | 'user'` (validator `userRole` in `schema.ts`); absent means `user`.
- `users.trustedLender`: boolean; absent means `false`.

Only `convex/admin.ts` writes them: `admin.setRole` (internal, CLI or dashboard) and `admin.setTrustedLender` (admins). Never derive a role from token claims or arguments; load the caller's row with the helpers above and check `isAdmin(user)`.

Listing rules are pure predicates in `convex/lib/permissions.ts`, used by the mutations that enforce them and by `tools.get` to report them:

| Predicate | True when |
|---|---|
| `canEditTool(user, tool)` | `user` owns the tool. Admins can't edit other people's listings |
| `canRemoveTool(user, tool)` | `canEditTool`, or `isAdmin(user)` |

`user` is the caller's row or `null`; both return `false` for `null`. Loan decisions (`loans.approve` / `decline` / `markReturned`) are owner only, admins included.

The UI reads server-computed flags, never the role: `tools.get` → `canEdit`, `canRemove`; `users.me` → `isAdmin`, `trustedLender`.

### Bootstrapping the first admin

The user signs in once (so `users.store` creates their row), then:

```bash
npx convex run admin:setRole '{"clerkUserId":"user_…","role":"admin"}'
```

Add `--prod` for the production deployment. The Clerk user id is the `clerkUserId` field on their `users` row (Convex dashboard → Data → `users`), and the `uid` that `users.me` returns. Demote with `"role":"user"`. An unknown `clerkUserId` throws `not_found`.

## Schema (`convex/schema.ts`)

| Table | Fields | Indexes |
|---|---|---|
| `users` | `clerkUserId`, `name`, `email?`, `photoUrl?`, `role?` (`userRole`: `admin` \| `user`), `trustedLender?` | `by_clerk_user_id` |
| `fcmTokens` | `userId`, `token`, `platform` (`android` \| `ios` \| `web`) | `by_token`, `by_user` |
| `tools` | `ownerId`, `name`, `category` (`toolCategory`), `condition` (`toolCondition`), `description`, `imageId?` (`_storage`) | `by_owner`, `by_category`, `by_image` (keeps a photo to one listing; `files.sweepOrphanUploads` checks it); search index `search_name` (`name`, filter on `category`) |
| `loans` | `toolId`, `ownerId` (denormalized from the tool), `borrowerId`, `startDate`, `endDate` (`YYYY-MM-DD`), `status` (`loanStatus`), `decidedAt?`, `returnedAt?` | `by_tool_and_status`, `by_borrower`, `by_owner`, `by_status_and_end_date` (overdue loans: `approved` with `endDate` before today) |
| `automationActivity` | `loanId`, `kind` (`automationKind`: `request_notification` \| `overdue_reminder`), `key` (`<kind>:<loanId>:<ref>`), `ref` (loan status or reminder UTC date), `status` (`automationStatus`: `sent` \| `failed`), `detail?`, `at` | `by_key` (idempotency), `by_loan_and_at` (a loan's newest activity) |
| `bookmarks` | `userId`, `toolId` | `by_user`, `by_user_and_tool`, `by_tool` (clears a removed tool's bookmarks) |

`schema.ts` also exports the shared validators `platform`, `toolCategory`, `toolCondition`, `loanStatus`, `automationKind`, `automationStatus` and `userRole`; functions use them in `args`, and modules derive TS types with `Infer<typeof …>`. See [lending.md](lending.md) for the tools/loans domain and [automation.md](automation.md) for `automationActivity`.

Index names are snake_case `by_<field>` (`by_clerk_user_id`, `by_token`, `by_user`). Name a multi-field index `by_<field>_and_<field>` after its fields in order, e.g. `loans.by_tool_and_status` (`['toolId', 'status']`), queried as `.withIndex('by_tool_and_status', (q) => q.eq('toolId', id).eq('status', 'approved'))`. Name a full-text search index `search_<field>` after its search field, e.g. `tools.search_name`, queried as `.withSearchIndex('search_name', (q) => q.search('name', term).eq('category', category))`; results come in relevance order, so `.order()` does not apply.

Change the schema by editing `schema.ts`. `convex dev` applies it on push and rejects changes that existing documents don't match.

## Functions

| Module | Function | Kind | Auth |
|---|---|---|---|
| `users` | `me` | query | optional (returns `null` when signed out). Returns `{ uid, email, displayName, photoUrl, isAdmin, trustedLender }`; the last two are `false` until `store` has run |
| `users` | `store`, `updateMe({ name })`, `deleteMe` | mutation | required |
| `notifications` | `registerFcmToken({ token, platform })` | mutation | required |
| `files` | `generateUploadUrl` | mutation | required |
| `files` | `getUrl({ storageId })` | query | none |
| `files` | `sweepOrphanUploads({ cursor? })` | internal mutation | not callable from clients; run by `crons.ts` every 6 h and by itself through the scheduler. Deletes uploads older than 24 h that no tool uses; returns the count deleted in this batch (see [Scheduled jobs](#scheduled-jobs-convexcronsts)) |
| `tools` | `listPublic({ categories?, search?, limit? })`, `suggestPublic({ search, categories? })`, `publicCategoryCounts` | query | none (no owner details; available tools only; counts only) |
| `tools` | `list({ categories?, search?, limit? })`, `suggest({ search, categories? })`, `get({ toolId })`, `myListings` | query | optional (`[]` / `null` when signed out). `get` also returns `ownerTrusted`, `canEdit` (`canEditTool`) and `canRemove` (`canRemoveTool`); both flags are `false` for a caller with no `users` row |
| `tools` | `create({ name, category, condition, description, imageId? })` | mutation | required. `imageId` must exist and not be used by any other listing (`requireImage`) |
| `tools` | `update({ toolId, name, category, condition, description, imageId? })` | mutation | required; owner only (`canEditTool`), admins included. `imageId`: omitted keeps the photo, `null` removes it, an id replaces it; a replaced or removed photo is deleted from storage once no other listing uses it (`releaseImage`). A new id goes through `requireImage`; passing the tool's current id is not a change and is not checked |
| `tools` | `remove({ toolId })` | mutation | required; owner or admin (`canRemoveTool`). Owner can't remove while on loan; an admin can. Deletes the tool's bookmarks and photo, declines its pending requests (scheduling a `declined` loan event for each), keeps other loans as history |
| `loans` | `myRequests`, `incoming` | query | optional (`[]` when signed out). `myRequests` rows include `ownerTrusted`; both include `lastAutomation` (`LoanAutomation \| null`) |
| `loans` | `request({ toolId, startDate, endDate })` | mutation | required; not the tool's owner. Schedules a `pending` loan event |
| `loans` | `approve({ loanId })`, `decline({ loanId })`, `markReturned({ loanId })` | mutation | required; tool owner only, admins included. Each schedules a loan event for the new status |
| `automation` | `deliverLoanEvent({ event, attempt })` | internal action | not callable from clients; scheduled by the loan mutations (`scheduleLoanEvent` in `lib/automation.ts`). POSTs the signed event to n8n, retries itself with backoff, records a `failed` activity after 5 attempts, or at once when the `N8N_*` URL or secret is unset |
| `automation` | `recordActivity({ loanId, kind, ref, status, detail? })` | internal mutation | not callable from clients; via `POST /automation/activity` and `deliverLoanEvent`. `loanId` is a `v.string()` resolved with `ctx.db.normalizeId('loans', …)`. Idempotent per key; returns `'created' \| 'updated' \| 'unchanged'` |
| `automation` | `overdueLoans({ today })` | internal query | not callable from clients; via `GET /automation/overdue-loans`. Returns `OverdueLoan[]` |
| `bookmarks` | `myBookmarkIds`, `myBookmarks` | query | optional (`[]` when signed out) |
| `bookmarks` | `add({ toolId })`, `remove({ toolId })` | mutation | required |
| `admin` | `allLoans({ paginationOpts })` | query | admin (`requireAdmin`). Every loan, newest first, paginated, as `AdminLoan` (`toolName` is `null` when the tool was removed; includes `ownerTrusted`) |
| `admin` | `setTrustedLender({ userId, trusted })` | mutation | admin (`requireAdmin`); returns `null` |
| `admin` | `setRole({ clerkUserId, role })` | internal mutation | not callable from clients; CLI or dashboard (see [Bootstrapping the first admin](#bootstrapping-the-first-admin)) |
| `seed` | `seed` | internal mutation | not callable from clients |
| `seed` | `toolsNeedingPhotos` | internal query | not callable from clients |
| `seed` | `setToolImage({ toolId, storageId })` | internal mutation | not callable from clients |
| `seed` | `seedPhotos` | internal action | not callable from clients |
| `demo` | `seed`, `setToolImage({ toolId, storageId })`, `unseed` | internal mutation | not callable from clients |
| `demo` | `toolsNeedingPhotos` | internal query | not callable from clients |
| `demo` | `seedPhotos({ limit? })` | internal action | not callable from clients |

See [storage.md](storage.md) and [fcm.md](fcm.md) for the upload and push-token flows, and [lending.md](lending.md) for tools and loans.

`tools.update` and `tools.remove` first run `upsertCurrentUser`, then `requireCurrentUser`, so a signed-in caller without a row gets one before the permission check.

Shared lending helpers live in `convex/lib/lending.ts`: `toolAvailability`, `toolImageUrl`, `userName`, `isTrustedLender`, `parseIsoDate`, `validateLoanDates`, `MAX_LOAN_DAYS`. `parseIsoDate` and `MAX_LOAN_DAYS` are also imported by the client (`features/lending/dates.ts`).

Automation helpers live in `convex/lib/automation.ts` (`activityKey`, `utcDate`, `convexErrorData`, `loanEvent`, `scheduleLoanEvent`, `latestAutomation`) and `convex/lib/signature.ts` (`signPayload`, `verifySignature`, `TIMESTAMP_HEADER`, `SIGNATURE_HEADER`, `SIGNATURE_TOLERANCE_SECONDS`). See [automation.md](automation.md).

## HTTP routes (`convex/http.ts`)

Served on `https://<deployment>.convex.site` (not `.convex.cloud`). They exist for the n8n workflows only and use no Clerk auth: each request must carry `x-lendloop-timestamp` and `x-lendloop-signature`, an HMAC-SHA256 of `<timestamp>.<body>` made with `N8N_API_SECRET` (`verifySignature`, 300 s window).

| Route | Calls | Response |
|---|---|---|
| `GET /automation/overdue-loans` | `internal.automation.overdueLoans({ today })`, `today` = the UTC date now | `200 { date, loans }` |
| `POST /automation/activity` | `internal.automation.recordActivity` with the body's `loanId`, `kind`, `ref`, `status`, `detail?` (other fields ignored) | `200 { outcome }` |

Status codes: `400` invalid JSON, body or arguments (incl. `invalid_argument` from the mutation: bad `ref`, or a `loanId` that `ctx.db.normalizeId('loans', …)` rejects); `401` missing, wrong or stale signature; `404` valid loan id, loan deleted (`not_found`); `500` `N8N_API_SECRET` unset. Details: [automation.md](automation.md#http-routes-convexhttpts).

`httpAction`s read the raw body with `request.text()` before verifying, then parse it; `ConvexError` codes from the internal functions are mapped to status codes with `convexErrorData`.

## Errors

Throw `ConvexError({ code, message })` for failures the client should handle. Codes in use:

| Code | Where |
|---|---|
| `unauthorized` | Signed out: `requireIdentity` and everything built on it (`upsertCurrentUser`, so every required-auth mutation). Signed in with no `users` row: `requireCurrentUser` / `requireAdmin` (`admin.allLoans`, `admin.setTrustedLender`) |
| `invalid_argument` | `tools.create` and `tools.update` (name 1–80 / description 1–280 characters after trimming; `requireImage`: `image not found` when the file isn't in storage, `image is already in use` when another listing, the caller's own included, has it), `loans.request` (dates, via `validateLoanDates`), `automation.recordActivity` (`ref` not a date / not a loan status; `loanId` not a loans id), `automation.overdueLoans` (`today` not a real date) |
| `not_found` | Tool: `tools.update`, `tools.remove`, `loans.request`, `bookmarks.add`. Request: `loans.approve` / `decline` / `markReturned`. Loan: `automation.recordActivity`. User: `admin.setTrustedLender` (`userId`), `admin.setRole` (`clerkUserId`) |
| `forbidden` | `tools.update` by anyone but the owner (admins included); `tools.remove` by a non-owner non-admin; `loans.request` on your own tool; `loans.approve` / `decline` / `markReturned` by anyone but the owner (admins included); `admin.allLoans` and `admin.setTrustedLender` by a non-admin |
| `conflict` | `loans.request` (duplicate pending request), `loans.approve` / `decline` / `markReturned` (wrong status; approving a tool already on loan), `tools.remove` by the owner while the tool is on loan |

`users.updateMe` throws a plain `Error('name must not be empty')` for a blank name, not a `ConvexError`, so the client gets no `code`.

The lending UI shows `data.message` through `errorMessage` in `features/lending/errors.ts` ([lending.md](lending.md#errors)).

## Database call style

`convex/tools.ts`, `convex/loans.ts`, `convex/admin.ts`, `convex/automation.ts`, `convex/seed.ts`, `convex/demo.ts`, `convex/lib/lending.ts`, `convex/lib/automation.ts` and their tests pass the table name to by-id calls:

```ts
const tool = await ctx.db.get('tools', toolId)
await ctx.db.patch('loans', loanId, { status: 'approved', decidedAt: Date.now() })
await ctx.db.delete('tools', toolId)
```

Other modules use the id-only form (`ctx.db.patch(id, …)`, `ctx.db.delete(id)`): `users.ts`, `notifications.ts`, `lib/auth.ts`, and `bookmarks.ts`'s `remove` (`ctx.db.delete(bookmark._id)`; its `ctx.db.get` calls use the table name). Both forms work; new code uses the table-name form. System tables are read with `ctx.db.system.get('_storage', id)`.

## Internal functions and seeding

`internalQuery` / `internalMutation` / `internalAction` are not exposed to clients; call them from other functions (`ctx.runMutation(internal.<module>.<fn>)`), the CLI, or the dashboard.

`convex/seed.ts` fills a dev database. Run in this order:

```bash
npx convex run seed:seed         # three users, twelve tools, two loans
npx convex run seed:seedPhotos   # photos for the seeded tools
```

| Function | Kind | What it does |
|---|---|---|
| `seed` | `internalMutation` | Inserts the seed data. Idempotent: returns `{ skipped: true }` if the seed user `seed_amara` exists |
| `toolsNeedingPhotos` | `internalQuery` | Seed users' tools (`seed_*` Clerk ids) with no `imageId` that have an entry in `SEED_IMAGES`; never real users' tools |
| `setToolImage({ toolId, storageId })` | `internalMutation` | Sets `imageId` only on a seed user's tool that still has no photo and returns `true`; otherwise (tool gone, already has a photo, not a seed tool) deletes the stored file and returns `false` |
| `seedPhotos` | `internalAction` | For each tool from `toolsNeedingPhotos`, downloads its photo from `SEED_IMAGES` (`convex/seedImages.ts`, openly licensed Wikimedia Commons files), stores it, and attaches it. Returns `{ attached, skipped, failed }` (`failed` lists tool names) |

`seedPhotos` is the action pattern for third-party calls: the `fetch` happens in an `internalAction`, reads go through `ctx.runQuery(internal.seed.toolsNeedingPhotos)`, and writes go through `ctx.runMutation(internal.seed.setToolImage)`, since queries and mutations can't call `fetch`. Downloads send a `User-Agent` (Wikimedia refuses requests without one) and must return an `image/*` content type. One failed tool doesn't stop the rest; a stored file that isn't attached is deleted. Re-running fetches only tools that still have no photo.

Both are dev only: never run them against production. Details in [lending.md](lending.md#seeding-dev-only).

`convex/demo.ts` is the demo catalogue: 12 demo neighbours (`demo_*` Clerk ids) and 117 tools with CC0 or public-domain photos (`convex/demoCatalog.ts`). It is for production too: `npx convex run --prod demo:seed`, then `demo:seedPhotos` until `remaining` is 0. `demo:unseed` removes it all. Its photos are fetched the same way as `seedPhotos`, with the shared `downloadImage` (`convex/lib/images.ts`). `demo:unseed` deletes each tool with `deleteListing` (exported from `convex/tools.ts`, the body of `tools.remove` after its permission checks). Details in [lending.md](lending.md#demo-catalogue-production-too).

## Scheduled jobs (`convex/crons.ts`)

```ts
const crons = cronJobs()
crons.interval('sweep orphan uploads', { hours: 6 }, internal.files.sweepOrphanUploads, {})
export default crons
```

| Job | Schedule | Function |
|---|---|---|
| `sweep orphan uploads` | every 6 hours (`crons.interval`) | `internal.files.sweepOrphanUploads` |

`files.sweepOrphanUploads({ cursor? })` (`internalMutation`, `cursor`: `string | null`, optional):

- Pages `ctx.db.system.query('_storage').order('asc')`, oldest first, `SWEEP_BATCH_SIZE` (100) files per run.
- Stops at the first file created within `ORPHAN_GRACE_MS` (24 h) of now; later files are newer, so nothing further is read and nothing is scheduled.
- Skips a file a tool uses (`tools.by_image`); deletes the rest with `ctx.storage.delete`.
- After a full batch with more to read (`!isDone && page.length === SWEEP_BATCH_SIZE`) it schedules itself: `ctx.scheduler.runAfter(0, internal.files.sweepOrphanUploads, { cursor: continueCursor })`.
- Returns how many files this batch deleted.

`ORPHAN_GRACE_MS` and `SWEEP_BATCH_SIZE` are exported from `convex/files.ts`.

> **Warning: the sweep deletes every file in `_storage` older than 24 h that `tools.imageId` does not reference.** `tools.imageId` is the only storage reference it checks. A new feature that stores files (avatars, attachments, seed assets kept outside `tools`, …) must reference them in a way `sweepOrphanUploads` checks (add an indexed lookup to its loop), or its files will be deleted within about 30 hours of upload.

New scheduled jobs go in `convex/crons.ts` and call `internal.*` functions only.

Not crons: loan-event delivery runs through the scheduler (`ctx.scheduler.runAfter(0, internal.automation.deliverLoanEvent, …)` from the mutation, then `runAfter(retryDelayMs(attempt), …)` for each retry), and the daily overdue reminders are scheduled in n8n, which calls `GET /automation/overdue-loans` ([automation.md](automation.md)).

## Adding a function

1. Write the test first in `convex/<module>.test.ts` (see Testing).
2. Export a `query`, `mutation` or `action` from `convex/<module>.ts`, with `args` validators from `convex/values`.
3. Check auth with the helpers above (`requireAdmin` for admin-only functions; a predicate in `lib/permissions.ts` for per-document rules the UI also needs to know). Read through indexes (`withIndex`) rather than `filter`.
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
- An admin caller: store the user, then set the role with the internal mutation (`convex/admin.test.ts`):

  ```ts
  import { api, internal } from './_generated/api'

  const asDana = t.withIdentity(dana)
  await asDana.mutation(api.users.store, {}) // setRole needs the users row
  await t.mutation(internal.admin.setRole, { clerkUserId: dana.subject, role: 'admin' })
  ```

  A Trusted Lender: `await asDana.mutation(api.admin.setTrustedLender, { userId, trusted: true })` as that admin.
- Time and the scheduler (`convex/files.test.ts`): turn on fake timers so `Date.now()` and `_creationTime` follow `vi.setSystemTime`, then drain scheduled functions with `t.finishAllScheduledFunctions(vi.runAllTimers)`:

  ```ts
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-06-01T00:00:00Z').getTime())
  })
  afterEach(() => vi.useRealTimers())

  await upload(t, SWEEP_BATCH_SIZE * 2 + 5)              // ctx.storage.store in t.run
  vi.setSystemTime(Date.now() + ORPHAN_GRACE_MS + 1)     // age the uploads
  expect(await t.mutation(internal.files.sweepOrphanUploads, {})).toBe(SWEEP_BATCH_SIZE)
  await t.finishAllScheduledFunctions(vi.runAllTimers)   // runs the self-scheduled batches
  ```

  Storage and scheduled jobs are read with `t.run(ctx => ctx.db.system.query('_storage').collect())` (or `'_scheduled_functions'` for scheduled jobs) and `ctx.db.system.get('_storage', id)`.
- Cron definitions (`convex/crons.test.ts`): import the default export of `crons.ts` and assert on `crons.crons`; nothing runs:

  ```ts
  import crons from './crons'

  expect(crons.isCrons).toBe(true)
  expect(Object.values(crons.crons)).toContainEqual({
    name: 'files:sweepOrphanUploads',
    args: [{}],
    schedule: { type: 'interval', hours: 6 },
  })
  ```
- HTTP actions (`convex/http.test.ts`): `t.fetch(path, init)` calls the routes in `http.ts` and returns a `Response`; build signed headers with `signPayload`:

  ```ts
  const timestamp = Math.floor(Date.now() / 1000)
  const res = await t.fetch('/automation/activity', {
    method: 'POST',
    headers: { [TIMESTAMP_HEADER]: String(timestamp), [SIGNATURE_HEADER]: await signPayload(API_SECRET, timestamp, body) },
    body,
  })
  expect(res.status).toBe(200)
  ```
- Env vars: `vi.stubEnv('N8N_API_SECRET', 'api-secret')` (functions read `process.env`), undone with `vi.unstubAllEnvs()` in `afterEach`. To test "unset", stub it to `''`.
- Outgoing `fetch` in actions (`convex/automation.test.ts`, `convex/seed.test.ts`): `vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response(null, { status: 202 })))`, undone with `vi.unstubAllGlobals()`; assert on `fetchMock.mock.calls`.
- Stored times: convex-test advances its clock about 1 ms per transaction even under fake timers, so assert `at` / `_creationTime` with `expect.closeTo(ms, -3)`, not `toBe`.
- Scheduled calls are found in `_scheduled_functions` by name: `job.name === getFunctionName(internal.automation.deliverLoanEvent)`; `job.args[0]` holds the args and `job.scheduledTime` the run time.
- Web Crypto rejects a zero-length HMAC key, so code that signs or verifies must check for an empty secret first (`verifySignature` returns `false`).
- Pure rules (`convex/lib/permissions.ts`, `isAdmin`) are tested without a backend by passing hand-built `Doc<'users'>` / `Doc<'tools'>` objects (`convex/lib/permissions.test.ts`).
- Client code that uses `convex/react` is tested by mocking `useQuery` / `useMutation` with `vi.mock('convex/react', ...)`.
