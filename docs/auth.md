---
topic: auth
last_verified: 2026-12-06
sources:
  - proxy.ts
  - app/layout.tsx
  - app/(auth)/login/[[...login]]/page.tsx
  - app/(auth)/register/[[...register]]/page.tsx
  - app/(dashboard)/dashboard/page.tsx
  - app/(dashboard)/dashboard/profileFromClerkUser.ts
  - app/(dashboard)/settings/page.tsx
  - components/layout/NavAuth.tsx
  - components/layout/SidebarUser.tsx
  - e2e/lending.spec.ts
  - lib/convex/ConvexClientProvider.tsx
  - convex/auth.config.ts
  - convex/lib/auth.ts
  - convex/admin.ts
  - convex/users.ts
  - server/trpc.ts
  - server/routers/auth.ts
---

# Authentication (Clerk)

Clerk owns sign-up, sign-in, sessions and the user profile UI. The app reads the session from Clerk on the server, and Convex verifies Clerk session tokens for data access.

| Where | How it knows who the user is |
|---|---|
| `proxy.ts` | `clerkMiddleware` — redirects signed-out visitors away from protected routes, and signed-in visitors from `/` to `/tools` |
| Server Components, route handlers | `await auth()` (user id) or `await currentUser()` (full profile) from `@clerk/nextjs/server` |
| Client Components | `useAuth()`, `useUser()`, `<Show>`, `<UserButton />` from `@clerk/nextjs` |
| Convex functions | `ctx.auth.getUserIdentity()` — the Clerk token, verified by Convex (see [convex.md](convex.md#auth)) |
| tRPC | `ctx.userId` from `createTRPCContext` (Clerk `auth()`) |

## Packages

- `@clerk/nextjs` (Core 3) — provider, components, server helpers, middleware
- `@clerk/ui` — the `shadcn` theme so Clerk's components match the app

## Setup

`.env.local`:

```
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
```

Pull them with `pnpm dlx clerk@latest env pull` once the project is linked to its Clerk application (`pnpm dlx clerk@latest link`), or copy them from the Clerk Dashboard. Never import `CLERK_SECRET_KEY` into client code.

For Convex, activate the **Convex integration** in the Clerk Dashboard (or create a JWT template named `convex`) and set the Frontend API URL on each Convex deployment:

```bash
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://<your-app>.clerk.accounts.dev
```

## Provider (`app/layout.tsx`)

`ClerkProvider` sits inside `<body>` (required by Core 3) and wraps the client `Providers`, so `ConvexClientProvider` can use Clerk's `useAuth`:

```tsx
<body>
  <ClerkProvider signInUrl="/login" signUpUrl="/register" appearance={{ theme: shadcn }}>
    <Providers>{children}</Providers>
  </ClerkProvider>
</body>
```

`app/globals.css` imports `@clerk/ui/themes/shadcn.css` for the theme.

## Route protection (`proxy.ts`)

```ts
const isProtectedRoute = createRouteMatcher([
  '/dashboard(.*)',
  '/settings(.*)',
  '/tools(.*)',
  '/listings(.*)',
  '/requests(.*)',
  '/incoming(.*)',
  '/bookmarks(.*)',
])

const isHome = createRouteMatcher(['/'])

export default clerkMiddleware(
  async (auth, req) => {
    if (isHome(req)) {
      const { userId } = await auth()
      if (userId) {
        const board = new URL('/tools', req.url)
        board.search = req.nextUrl.search
        return NextResponse.redirect(board)
      }
    }
    if (isProtectedRoute(req)) await auth.protect()
  },
  { signInUrl: '/login', signUpUrl: '/register' },
)
```

Signed-in visitors don't see the home page: a request for `/` redirects (307) to `/tools`, keeping the query, since the board reads the same `?q=` and `?category=`. The signed-in sidebar's logo links straight to `/tools` to skip the hop, and signing out (`redirectUrl: '/'`) lands on the home page as before. `__tests__/proxy.test.ts` runs the handler with Clerk's wrapper stubbed out.

Add new protected sections to `createRouteMatcher`. Pages still check for a user themselves (`if (!user) redirect('/login')`) so they stay safe if the matcher changes.

### Redirect back after sign-in

1. `auth.protect()` redirects a signed-out request to `signInUrl` with the requested URL attached: `/login?redirect_url=<path and query>`.
2. Clerk's `<SignIn>` (and `<SignUp>`, if the user switches to `/register`) prefers `redirect_url`, so the user lands back on the exact page, e.g. `/tools/<id>` or `/tools?category=garden`.
3. `fallbackRedirectUrl="/tools"` applies only when there is no `redirect_url`, such as the header's plain `/login` link.

The bookmark button builds the same kind of link itself: a signed-out click goes to `/login?redirect_url=<origin>/tools/<id>?bookmark=1`, and the tool's page bookmarks it after sign-in (see [lending.md](lending.md#bookmarks)).

`e2e/lending.spec.ts` asserts the `redirect_url` for `/tools/<id>`, `/tools?category=garden`, `/listings`, `/listings/new`, `/requests`, `/incoming` and `/bookmarks`, and for a bookmark clicked on the home page.

## Sign-in and sign-up pages

Clerk's prebuilt components on optional catch-all routes, so Clerk can use sub-paths for its steps (verification, SSO callbacks):

| Route | File | Component |
|---|---|---|
| `/login` | `app/(auth)/login/[[...login]]/page.tsx` | `<SignIn path="/login" signUpUrl="/register" fallbackRedirectUrl="/tools" />` |
| `/register` | `app/(auth)/register/[[...register]]/page.tsx` | `<SignUp path="/register" signInUrl="/login" fallbackRedirectUrl="/tools" />` |

Which methods appear (email, Google, …) is configured in the Clerk Dashboard, not in code.

## Signed-in UI

- `components/layout/NavAuth.tsx` (home header, right side): `<Show when="signed-out">` shows a Sign in link to `/login`, then "Lend a tool" (`/listings/new`, which asks for sign-in first); `<Show when="signed-in">` shows "Go to the board" (`/tools`), then `<UserButton />`. It renders on the server, so it is wrapped in `<Suspense>`.
- `components/layout/SidebarUser.tsx` (the sidebar footer, in `AppSidebar.tsx`): the signed-in user as a row styled like the nav items, a `SidebarMenuButton` with a 32px avatar filling its height (no padding around it) (`useUser()`'s `imageUrl`, initials as the fallback) and the name (the email when there is none). It opens a dropdown with the name and email, **Manage account** (`useClerk().openUserProfile()`: Clerk's profile modal) and **Sign out** (`useClerk().signOut({ redirectUrl: '/' })`). On the icon rail only the avatar shows. It renders nothing until Clerk has a signed-in user.

## Reading the user on the server

```tsx
import { currentUser } from '@clerk/nextjs/server'

export default async function SettingsPage() {
  const user = await currentUser()
  if (!user) redirect('/login')
  return <p>{user.primaryEmailAddress?.emailAddress}</p>
}
```

The dashboard turns the Clerk user into its profile fallback with `profileFromClerkUser` and swaps in the live Convex profile on the client ([data-fetching.md](data-fetching.md#server-components)). Use `auth()` instead of `currentUser()` when only the user id is needed: it reads the session without a Clerk API call.

## tRPC

`createTRPCContext` puts the Clerk user id on the context; `protectedProcedure` throws `UNAUTHORIZED` when it is null and narrows `ctx.userId` to `string`:

```ts
export async function createTRPCContext({ req }: { req: NextRequest }) {
  const { userId } = await auth()
  return { req, userId }
}
```

## Roles (Convex, not Clerk)

Clerk says who the user is; Convex says what they may do. The role (`admin` | `user`) and the Trusted Lender mark are fields on the Convex `users` row, not Clerk metadata or token claims ([ADR 0013](adr/0013-roles-in-convex.md)).

- Set only by `convex/admin.ts`: `admin.setRole` (internal; run from the CLI or Convex dashboard) and `admin.setTrustedLender` (admins only). Signing in (`users.store` → `upsertCurrentUser`) never changes them.
- Enforced in Convex functions with `requireAdmin` / `requireCurrentUser` (`convex/lib/auth.ts`) and the predicates in `convex/lib/permissions.ts`.
- The app reads flags Convex computes: `users.me` → `isAdmin`, `trustedLender`; `tools.get` → `canEdit`, `canRemove`. The Clerk session (`auth()`, `useUser()`, `proxy.ts`) has no role.
- Not visible in the Clerk Dashboard. Make the first admin after they sign in once: `npx convex run admin:setRole '{"clerkUserId":"user_…","role":"admin"}'` ([convex.md](convex.md#bootstrapping-the-first-admin)).

## Testing

- Components: mock `@clerk/nextjs` (`Show`, `UserButton`, `useAuth`, `useUser`, `useClerk`) — see `components/layout/__tests__/NavAuth.test.tsx` and `SidebarUser.test.tsx`.
- tRPC: mock `@clerk/nextjs/server`'s `auth` to resolve `{ userId }` — see `server/routers/__tests__/auth.test.ts`.
- Convex functions: `t.withIdentity({ subject: 'user_123', ... })` simulates a verified Clerk token. For an admin, store the user and run `internal.admin.setRole` ([testing.md](testing.md#admin-callers-in-convex-tests)).
- E2E (`e2e/auth.spec.ts`, `e2e/lending.spec.ts`) checks the redirects (including `redirect_url`) and that the Clerk pages render. Full sign-in flows need `@clerk/testing` and a Clerk test user.
