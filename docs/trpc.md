---
topic: trpc
last_verified: 2026-12-05
sources:
  - server/trpc.ts
  - server/routers/_app.ts
  - server/routers/auth.ts
  - app/api/trpc/[trpc]/route.ts
  - lib/trpc/client.tsx
  - lib/trpc/server.ts
  - app/providers.tsx
---

# tRPC

tRPC v11 with React Query v5, wired into Next.js App Router.

**App data lives in Convex** (`convex/`, used through `convex/react`). Use tRPC for server-only work that needs the signed-in user or server secrets and doesn't belong in Convex.

## Package setup

```json
"@trpc/server": "^11.18.0",
"@trpc/client": "^11.18.0",
"@trpc/react-query": "^11.18.0",
"@tanstack/react-query": "^5.101.1",
"zod": "^4.4.3"
```

## Context and initialization (`server/trpc.ts`)

```ts
export interface TRPCContext {
  req: NextRequest
  userId: string | null
}

export async function createTRPCContext({ req }: { req: NextRequest }): Promise<TRPCContext>
```

`createTRPCContext` calls `auth()` from `@clerk/nextjs/server` and returns `{ req, userId }`, where `userId` is the Clerk user id or `null` when signed out.

### Procedure types

**`publicProcedure`** — alias for `t.procedure`. No auth check.

**`protectedProcedure`** — middleware runs before the handler:
- Throws `TRPCError({ code: 'UNAUTHORIZED' })` when `ctx.userId` is `null`.
- Otherwise passes `ctx.userId` on as a `string`.

**`createCallerFactory`** — exported from `t.createCallerFactory`; used by `lib/trpc/server.ts` to build server-side callers.

## Routers (`server/routers/`)

### Root router (`server/routers/_app.ts`)

```ts
export const appRouter = router({
  auth: authRouter,
})

export type AppRouter = typeof appRouter
```

`AppRouter` is the single type exported to the client.

### `auth` router (`server/routers/auth.ts`)

Uses `protectedProcedure`.
- `session` — query, returns `{ authenticated: true, userId }`.

Sign-out is Clerk's job (`<UserButton />` or `useClerk().signOut()`), not a tRPC mutation.

## HTTP handler (`app/api/trpc/[trpc]/route.ts`)

```ts
const handler = (req: NextRequest) =>
  fetchRequestHandler({
    endpoint: '/api/trpc',
    req,
    router: appRouter,
    createContext: () => createTRPCContext({ req }),
  })

export { handler as GET, handler as POST }
```

All tRPC requests (batch GET and mutation POST) hit `/api/trpc/[trpc]`.

## Client setup (`lib/trpc/client.tsx`)

```ts
export const trpc = createTRPCReact<AppRouter>()
```

`trpc` is the typed client used in Client Components.

### `getBaseUrl()`

- In the browser: returns `''` (relative URL, same origin).
- On Vercel: returns `https://${process.env.VERCEL_URL}`.
- Elsewhere (local server-side): returns `'http://localhost:3000'`.

### `TRPCProvider`

```tsx
export function TRPCProvider({ children }: { children: React.ReactNode })
```

Creates a `QueryClient` and a `trpc` HTTP batch link client, both memoized in `useState`. Wraps children with `trpc.Provider` and `QueryClientProvider`. This is a `'use client'` component.

## Server-side caller (`lib/trpc/server.ts`)

```ts
export const createServerCaller = cache(async () => {
  const headerList = await headers()
  const req = new Request('http://internal', { headers: headerList }) as NextRequest
  const ctx = await createTRPCContext({ req })
  return createCaller(ctx)
})
```

`createServerCaller` is wrapped in React's `cache()` so it is deduplicated per request. It forwards the incoming request headers (including `Cookie` and `Authorization`) to the context, which means `protectedProcedure` checks work for server-rendered pages.

**Usage in a Server Component:**

```tsx
import { createServerCaller } from '@/lib/trpc/server'

export default async function AccountPage() {
  const caller = await createServerCaller()
  const { userId } = await caller.auth.session()
  return <p>Signed in as {userId}</p>
}
```

## Provider wiring (`app/providers.tsx` + `app/layout.tsx`)

`app/providers.tsx` is a thin `'use client'` wrapper. From outermost to innermost: `NuqsAdapter` (URL search-param state), `ConvexClientProvider` (Convex client authenticated with Clerk), `TRPCProvider` (React Query + tRPC). A `Toaster` is rendered as a sibling inside `NuqsAdapter`:

```tsx
'use client'
import { TRPCProvider } from '@/lib/trpc/client'
import { ConvexClientProvider } from '@/lib/convex/ConvexClientProvider'
import { NuqsAdapter } from 'nuqs/adapters/next/app'
import { Toaster } from '@/components/ui/sonner'

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <NuqsAdapter>
      <ConvexClientProvider>
        <TRPCProvider>{children}</TRPCProvider>
      </ConvexClientProvider>
      <Toaster richColors position="top-right" />
    </NuqsAdapter>
  )
}
```

`app/layout.tsx` wraps `<Providers>` in `ClerkProvider` inside `<body>` (see [auth.md](auth.md#provider-applayouttsx)):

```tsx
<body className="min-h-full flex flex-col">
  <ClerkProvider signInUrl="/login" signUpUrl="/register" appearance={{ theme: shadcn }}>
    <Providers>{children}</Providers>
  </ClerkProvider>
</body>
```

## Usage patterns

### Server Component

```tsx
// No 'use client' — runs on the server
import { createServerCaller } from '@/lib/trpc/server'

export default async function AccountPage() {
  const caller = await createServerCaller()
  const { userId } = await caller.auth.session()
  return <p>{userId}</p>
}
```

### Client Component

```tsx
'use client'
import { trpc } from '@/lib/trpc/client'

export function SessionBadge() {
  const { data, isLoading, isError } = trpc.auth.session.useQuery()

  if (isLoading) return <p>Loading…</p>
  if (isError) return <p>Signed out</p>
  return <p>{data.userId}</p>
}
```

### Mutation in a Client Component

```tsx
'use client'
import { trpc } from '@/lib/trpc/client'

export function SendReportButton() {
  const send = trpc.reports.send.useMutation()
  return (
    <button onClick={() => send.mutate()} disabled={send.isPending}>
      Send report
    </button>
  )
}
```

## Adding a new router

1. Create `server/routers/<feature>.ts` and export a `router({})` built from `publicProcedure` or `protectedProcedure`.
2. Import it in `server/routers/_app.ts` and add it to `appRouter`.
3. The new procedures are immediately available to `trpc.<feature>.*` in Client Components and `caller.<feature>.*` in Server Components.

```ts
// server/routers/posts.ts
import { publicProcedure, router } from '../trpc'

export const postsRouter = router({
  list: publicProcedure.query(async () => {
    return []
  }),
})
```

```ts
// server/routers/_app.ts
import { postsRouter } from './posts'

export const appRouter = router({
  auth: authRouter,
  posts: postsRouter,   // add here
})
```

## Testing

Procedures are tested directly via `appRouter.createCaller(ctx)` — no HTTP server needed.

`createTRPCContext` calls Clerk's `auth()`, so **every test file that calls `createTRPCContext` must mock `@clerk/nextjs/server`**. Pattern from `server/routers/__tests__/auth.test.ts`:

```ts
import { describe, it, expect, vi } from 'vitest'
import type { NextRequest } from 'next/server'
import { appRouter } from '../_app'
import { createTRPCContext } from '../../trpc'

const mockAuth = vi.hoisted(() => vi.fn())
vi.mock('@clerk/nextjs/server', () => ({ auth: mockAuth }))

function makeContext(userId: string | null) {
  mockAuth.mockResolvedValue({ userId })
  return createTRPCContext({ req: new Request('http://localhost/api/trpc') as NextRequest })
}

it('throws UNAUTHORIZED when signed out', async () => {
  const caller = appRouter.createCaller(await makeContext(null))
  await expect(caller.auth.session()).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
})

it('returns the Clerk user id when signed in', async () => {
  const caller = appRouter.createCaller(await makeContext('user_123'))
  await expect(caller.auth.session()).resolves.toEqual({ authenticated: true, userId: 'user_123' })
})
```

For procedures that call `fetch`, stub it with `vi.stubGlobal('fetch', mockFetch)` before the test suite.
