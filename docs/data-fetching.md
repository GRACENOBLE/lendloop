---
topic: data-fetching
last_verified: 2026-12-08
sources:
  - convex/users.ts
  - convex/admin.ts
  - features/admin/components/AdminLoans.tsx
  - components/layout/AppSidebar.tsx
  - lib/convex/ConvexClientProvider.tsx
  - app/providers.tsx
  - lib/trpc/server.ts
  - lib/trpc/client.tsx
  - features/lending/hooks/useSignedInQuery.ts
  - features/lending/hooks/useToolPages.ts
  - features/lending/errors.ts
---

# Data Fetching

## Where data comes from

| Data | Source | How |
|---|---|---|
| App data (users, loans, files…) | Convex | `useQuery` / `useMutation` from `convex/react` in Client Components |
| Who is signed in (server side) | Clerk | `await auth()` / `await currentUser()` from `@clerk/nextjs/server` in Server Components, route handlers and Server Actions |
| Server-only work needing the session or secrets | tRPC | `createServerCaller()` or `trpc.*` hooks; see [trpc.md](trpc.md) |

Convex queries are **reactive**: when the data changes, every component using it re-renders. There is no need to refetch, poll or revalidate.

## Reading Convex data

```tsx
'use client'
import { useQuery } from 'convex/react'
import { api } from '@/convex/_generated/api'

export function Greeting() {
  const me = useQuery(api.users.me)
  if (me === undefined) return <p>Loading…</p>   // still loading
  if (me === null) return <p>Signed out</p>       // query returned null
  return <p>Hi {me.displayName}</p>
}
```

`useQuery` returns `undefined` while loading. Pass `'skip'` as the args to hold a query until its inputs are ready: `useQuery(api.x.get, id ? { id } : 'skip')`.

`users.me` returns `{ uid, email, displayName, photoUrl, isAdmin, trustedLender }` (or `null` signed out). `isAdmin` and `trustedLender` are `false` until `users.store` has created the row. The UI uses `isAdmin` only to decide what to show (`AppSidebar`'s Admin group, `AdminLoans`); Convex enforces the role itself.

### Paginated queries

`admin.allLoans` takes `paginationOpts` and returns a `PaginationResult`, read with `usePaginatedQuery`. `AdminLoans` (`features/admin/components/AdminLoans.tsx`) skips it until `users.me` confirms an admin, because it throws for anyone else:

```tsx
const me = useSignedInQuery(api.users.me, {})
const isAdmin = me?.isAdmin === true
const { results, status, loadMore } = usePaginatedQuery(api.admin.allLoans, isAdmin ? {} : 'skip', {
  initialNumItems: 25,
})
// status: 'LoadingFirstPage' | 'CanLoadMore' | 'LoadingMore' | 'Exhausted'
// loadMore(25) fetches the next page
```

Leave `paginationOpts` out of the args; `usePaginatedQuery` supplies it.

The tool lists (`tools.listPublic`, `tools.list`) aren't cursor-paginated: they merge several categories, search, and (public) skip tools on loan, which a single `paginate` can't. They take a `limit` instead, and `useToolPages` (`features/lending/hooks/useToolPages.ts`) asks for five rows of the grid, then five more on each "Load more". See [lending.md](lending.md#usetoolpages-featureslendinghooksusetoolpagests).

### Queries that answer differently when signed out

Convex renders children before Clerk's token reaches it, so a query that returns `[]` or `null` for signed-out callers (`tools.list`, `tools.get`, `loans.myRequests`, …) first runs signed out and flashes an empty or "not found" state. `useSignedInQuery` (`features/lending/hooks/useSignedInQuery.ts`) skips the query while `useConvexAuth().isLoading`, so it stays `undefined` (loading) until auth settles:

```tsx
const tool = useSignedInQuery(api.tools.get, { toolId })
if (tool === undefined) return <ToolDetailSkeleton />
if (tool === null) return <ToolNotFound />
```

Queries that answer the same either way (`tools.listPublic`, `tools.publicCategoryCounts`) use plain `useQuery`. `ToolBoard` gets the same wait from `useToolPages`' `skip` option, given `useConvexAuth().isLoading`.

## Writing Convex data

```tsx
'use client'
import { useMutation } from 'convex/react'
import { api } from '@/convex/_generated/api'

export function RenameButton() {
  const updateMe = useMutation(api.users.updateMe)
  return <button onClick={() => updateMe({ name: 'New name' })}>Rename</button>
}
```

Every `useQuery` that reads the changed documents updates automatically after the mutation commits.

## Server Components

- Prefer rendering what Clerk already knows on the server and letting a small Client Component swap in live Convex data: pass the server's value as a `fallback` prop and show `useQuery(…) ?? fallback`.
- To read Convex as the user on the server, get a Convex token from Clerk and pass it to `fetchQuery` from `convex/nextjs`: `const token = await (await auth()).getToken({ template: 'convex' })`, then `fetchQuery(api.users.me, {}, { token })`. The result is a one-off snapshot, not reactive.
- For public data that needs no user, call `fetchQuery` without a token.

Keep `"use client"` on the smallest component that needs it.

## Errors

- A query or mutation that throws rejects on the client. Mutations reject their promise; queries throw during render, so wrap them in an error boundary (`error.tsx`).
- Functions throw `ConvexError({ code, message })` for expected failures such as `unauthorized`. Read `error.data` on the client to tell them apart. Codes in use are listed in [convex.md](convex.md#errors).
- The lending UI shows mutation failures with `toast.error(errorMessage(err, fallback))`; `errorMessage` (`features/lending/errors.ts`) returns a `ConvexError`'s `data.message` (capitalized) or the fallback for anything else.
- In Server Components, throw to render `error.tsx` and call `notFound()` for 404s.

## Caching (Next.js 16)
Next.js caching only applies to `fetch` and Server Components. Convex data is cached and kept fresh by the Convex client. Check `node_modules/next/dist/docs/` for current Next.js defaults before relying on them.

See [convex.md](convex.md) for the backend itself: schema, auth, adding functions and testing.
