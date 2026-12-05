---
topic: convex
last_verified: 2026-12-05
sources:
  - convex/schema.ts
  - convex/auth.config.ts
  - convex/lib/auth.ts
  - convex/users.ts
  - convex/notifications.ts
  - convex/files.ts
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

The Clerk user id (`user_…`) is `identity.subject`.

## Schema (`convex/schema.ts`)

| Table | Fields | Indexes |
|---|---|---|
| `users` | `clerkUserId`, `name`, `email?`, `photoUrl?` | `by_clerk_user_id` |
| `fcmTokens` | `userId`, `token`, `platform` (`android` \| `ios` \| `web`) | `by_token`, `by_user` |

Index names are snake_case `by_<field>` (`by_clerk_user_id`, `by_token`, `by_user`). Name a multi-field index `by_<field>_and_<field>` after its fields in order. None exists yet.

Change the schema by editing `schema.ts`. `convex dev` applies it on push and rejects changes that existing documents don't match.

## Functions

| Module | Function | Kind | Auth |
|---|---|---|---|
| `users` | `me` | query | optional (returns `null` when signed out) |
| `users` | `store`, `updateMe({ name })`, `deleteMe` | mutation | required |
| `notifications` | `registerFcmToken({ token, platform })` | mutation | required |
| `files` | `generateUploadUrl` | mutation | required |
| `files` | `getUrl({ storageId })` | query | none |

See [storage.md](storage.md) and [fcm.md](fcm.md) for the upload and push-token flows.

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
- Client code that uses `convex/react` is tested by mocking `useQuery` / `useMutation` with `vi.mock('convex/react', ...)`.
