---
topic: routing
last_verified: 2026-12-06
sources:
  - app/layout.tsx
  - app/page.tsx
  - app/not-found.tsx
  - app/error.tsx
  - app/global-error.tsx
  - app/(auth)/layout.tsx
  - app/(auth)/login/page.tsx
  - app/(auth)/register/page.tsx
  - app/(auth)/sso-callback/page.tsx
  - features/auth/server.ts
  - features/auth/redirects.ts
  - proxy.ts
  - app/(dashboard)/layout.tsx
  - app/(dashboard)/settings/page.tsx
  - app/(dashboard)/tools/page.tsx
  - app/(dashboard)/tools/[toolId]/page.tsx
  - app/(dashboard)/tools/[toolId]/error.tsx
  - app/(dashboard)/listings/page.tsx
  - app/(dashboard)/listings/new/page.tsx
  - app/(dashboard)/listings/[toolId]/edit/page.tsx
  - app/(dashboard)/listings/[toolId]/edit/error.tsx
  - app/(dashboard)/requests/page.tsx
  - app/(dashboard)/incoming/page.tsx
  - app/(dashboard)/bookmarks/page.tsx
  - app/(dashboard)/admin/loans/page.tsx
  - components/layout/AppSidebar.tsx
  - next.config.ts
---

# Routing

## Router
App Router only. No Pages Router. Never create files in a `pages/` directory.

## File conventions
| File | Purpose |
|---|---|
| `app/layout.tsx` | Shared layout wrapping children. Root layout is required. |
| `app/page.tsx` | Route UI — the public face of a URL segment |
| `loading.tsx` | Suspense boundary shown while a segment's server render is on its way. There is no root one: `app/(dashboard)/loading.tsx` shows `PageLoader` (the logo mark, turning) centered in the content area, so a sidebar click changes the page at once while the sidebar and top bar stay. The page then shows its own skeleton while its Convex data loads, then the data. |
| `app/error.tsx` | Error boundary for a segment (must be `"use client"`) |
| `app/not-found.tsx` | 404 UI for the segment |
| `app/global-error.tsx` | Top-level error boundary that catches errors in the root layout (must be `"use client"`; must include its own `<html>` and `<body>` tags) |

## Root layout (`app/layout.tsx`)
- Must export `metadata` and a default `RootLayout` component.
- Sets up fonts (Google Sans + Geist Mono via `next/font/google`), global CSS, `<html>` and `<body>`.
- Font CSS variables: `--font-sans` (Google Sans), `--font-geist-mono` (Geist Mono) — used in `globals.css` via `@theme inline`.
- `<html>` carries font variable classes and `h-full antialiased`; `<body>` has `min-h-full flex flex-col`.
- Children are wrapped in a `<Providers>` component (`app/providers.tsx`): nuqs, Convex, tRPC, `SmoothScroll`, Radix's `TooltipProvider` (needed by every `Tooltip`), and the toaster.

## Nested routes
Add route segments as directories under `app/`:
```
app/
  listings/
    page.tsx        → /listings
    new/
      page.tsx      → /listings/new
```

## Route groups
Use `(groupName)/` to group routes without affecting the URL. The project currently has two route groups:

```text
app/
  (auth)/
    layout.tsx                → shared AuthShell: brand panel (from lg) beside the form
    login/page.tsx            → /login         (SignInForm; signed in → redirect to the destination)
    register/page.tsx         → /register      (SignUpForm; signed in → redirect to the destination)
    sso-callback/page.tsx     → /sso-callback  (SsoCallback: Google's return, Clerk <HandleSSOCallback>)
    __tests__/auth-pages.test.tsx
  (dashboard)/
    layout.tsx          → shared layout: SidebarProvider + AppSidebar + SidebarInset;
                          reads sidebar_state cookie to set default open state.
                          Inset, after Gigz: a grey frame (bg-muted) pinned to the
                          screen (h-svh), the sidebar folding to an icon rail
                          (collapsible="icon"), and the page a white rounded card
                          whose content scrolls inside it: AppScroll, its own
                          Lenis instance ([data-app-scroll]). Top bar: SidebarTrigger,
                          HeaderToolSearch, "List a tool".
    settings/page.tsx         → /settings
    tools/page.tsx            → /tools              (the lending board; ?category= (any number) and ?q= filters, set from the top bar)
    tools/[toolId]/page.tsx   → /tools/:toolId      (tool detail + borrow form)
    tools/[toolId]/error.tsx  → error boundary for the tool page
    listings/page.tsx         → /listings           (the caller's tools)
    listings/new/page.tsx     → /listings/new       (list a tool)
    listings/[toolId]/edit/page.tsx  → /listings/:toolId/edit  (edit a listing; owner only, decided by tools.get's canEdit)
    listings/[toolId]/edit/error.tsx → error boundary for the edit page
    requests/page.tsx         → /requests           (the caller's borrow requests)
    incoming/page.tsx         → /incoming           (requests on the caller's tools)
    bookmarks/page.tsx        → /bookmarks          (the caller's saved items)
    admin/loans/page.tsx      → /admin/loans        (every loan, for admins; AdminLoans shows "Admins only" to others)
```

`app/page.tsx` (`/`) is public: a search band, then categories beside the public tool feed (`?category=`, `?q=`). `app/privacy/page.tsx` (`/privacy`) and `app/terms/page.tsx` (`/terms`) are public too: the privacy policy and terms of use (`LegalPage`, `components/legal/`), linked from the footer strip and from under the sign-in and sign-up forms. Everything under `(dashboard)` is signed-in only. `AppSidebar` links to Tools (`/tools`), My listings, My requests, Saved items (`/bookmarks`), Incoming requests and Settings, plus All loans (`/admin/loans`) in an Admin group shown only when `users.me` returns `isAdmin`. The lending and admin routes are described in [lending.md](lending.md#routes-and-views).

No route file checks roles. `/admin/loans` is protected for sign-in like the rest; whether the caller is an admin is decided in Convex (`admin.allLoans` throws `forbidden`) and reflected by `AdminLoans`.

### Protection and redirect-back

`proxy.ts` protects `/settings(.*)`, `/tools(.*)`, `/listings(.*)`, `/requests(.*)`, `/incoming(.*)`, `/bookmarks(.*)` and `/admin(.*)` with Clerk's `auth.protect()`. It checks sign-in only, not roles. A signed-out request is redirected to `/login?redirect_url=<requested URL>` (query string included, e.g. `/tools?category=garden`). The auth pages read it with `destinationFrom(searchParams)` (`features/auth/server.ts`), which runs it through `safeRedirect` (`features/auth/redirects.ts`): same-origin paths are kept, anything else (another origin, `javascript:`, an auth page) becomes `/tools`, as does a missing `redirect_url`. The forms send the user there after sign-in or sign-up.

Every `(dashboard)` page also calls `currentUser()` from `@clerk/nextjs/server` and redirects to `/login` when it is null. The sign-in and sign-up routes are plain routes: every step (code entry, forgot password) is a state of the form on the same URL, and sub-paths such as `/login/tasks/*` 404. See [auth.md](auth.md#sign-in-and-sign-up-pages).

## Dynamic segments
```
app/(dashboard)/tools/[toolId]/page.tsx           → /tools/<id>
app/(dashboard)/listings/[toolId]/edit/page.tsx   → /listings/<id>/edit
```
Access via props: `{ params }: { params: Promise<{ toolId: string }> }` in Next.js 16, then `const { toolId } = await params`. Both pages validate the id's shape with `isConvexIdShape` before passing it to Convex, and render `ToolNotFound` for a malformed one.

## Default component type
All route files (`page.tsx`, `layout.tsx`) are **Server Components** by default.
Do not add `"use client"` to layout or page files unless you have a concrete reason.

## Navigation
Use `<Link href="/path">` from `next/link` — never `<a href>` for internal navigation.
Programmatic navigation: `import { useRouter } from 'next/navigation'` (client components only).

## Error pages

Three special files handle runtime errors and missing routes at the root segment level.

| File | Trigger | Component type | Notes |
|---|---|---|---|
| `app/not-found.tsx` | `notFound()` call or unmatched URL | Server Component | Renders a 404 page with a link back to `/`. No `"use client"` directive. |
| `app/error.tsx` | Uncaught error thrown inside a route segment | Client Component | Receives `error: Error & { digest?: string }` and `reset: () => void` props. Its "Try again" is `ReloadButton` (`components/common/`), which reloads the whole page; `reset` goes unused, since re-rendering the segment rarely gets past an error from the server render. `app/global-error.tsx` does the same. |
| `app/global-error.tsx` | Uncaught error in the root layout itself | Client Component | Same props as `error.tsx`. Must render its own `<html>` and `<body>` tags because the root layout is unavailable when this boundary fires. |

`error.tsx` and `global-error.tsx` must have `"use client"` at the top — Next.js requires error boundaries to be Client Components. `not-found.tsx` has no such requirement and is a Server Component.

Segment-level boundaries sit next to their page. `app/(dashboard)/tools/[toolId]/error.tsx` receives `{ error, retry }`, logs `error` to the console, and renders `ToolNotFound` with `ReloadButton` ("Try again", a full page reload; `retry` goes unused). `app/(dashboard)/listings/[toolId]/edit/error.tsx` does the same, with `ToolNotFound` titled "We couldn't load this listing" (e.g. a well-shaped id for another table, rejected by `tools.get`'s argument validation).

`error.digest` is an opaque server-generated hash surfaced in both the UI and server logs; display it as a reference string when present so users can report it.
