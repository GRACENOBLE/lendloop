# Web Docs Index

Topic-based documentation for the Next.js web app. Each file covers one concern.
The `docs` agent reads this index first to locate the right file.

| Topic | File | Source files covered |
|---|---|---|
| App Router structure & route conventions, protected routes, error boundaries | [routing.md](routing.md) | `app/layout.tsx`, `app/page.tsx`, `app/(auth)/`, `app/(dashboard)/`, `proxy.ts`, `next.config.ts` |
| Convex backend — schema, auth, roles and permissions, functions, errors, scheduled jobs (crons), testing | [convex.md](convex.md) | `convex/`, `lib/convex/ConvexClientProvider.tsx` |
| Tool-lending board — tools, loans, public vs signed-in data, routes, sign-in gate, listing edit/remove, Trusted Lender, admin All loans, photos, errors, seeding | [lending.md](lending.md) | `convex/tools.ts`, `convex/loans.ts`, `convex/admin.ts`, `convex/lib/lending.ts`, `convex/lib/permissions.ts`, `convex/seed.ts`, `features/lending/`, `features/admin/`, `app/(dashboard)/{tools,listings,requests,incoming,bookmarks,admin}/`, `proxy.ts` |
| Data fetching patterns — Convex queries/mutations, paginated queries, session data, tRPC | [data-fetching.md](data-fetching.md) | `convex/users.ts`, `app/(dashboard)/dashboard/`, `lib/trpc/`, `features/lending/hooks/useSignedInQuery.ts`, `features/admin/components/AdminLoans.tsx` |
| tRPC v11 + React Query v5 — routers, context, client/server usage | [trpc.md](trpc.md) | `server/trpc.ts`, `server/routers/_app.ts`, `lib/trpc/client.tsx`, `lib/trpc/server.ts`, `app/providers.tsx` |
| Styling with Tailwind CSS v4 | [styling.md](styling.md) | `app/globals.css`, `postcss.config.mjs` |
| Component conventions — folders, feature components (ListingForm, RemoveListingButton, TrustedLenderBadge, admin, auth), icons | [components.md](components.md) | `components/ui/`, `components/common/`, `components/layout/`, `components/home/`, `features/` (lending, admin, auth), `lib/utils.ts` |
| Testing patterns — Vitest, convex-test, admin callers, fake timers and scheduled functions, crons, mocking convex/react (incl. usePaginatedQuery) and Clerk (incl. faking the signal hooks), Playwright | [testing.md](testing.md) | `vitest.config.ts`, `vitest.setup.ts`, `playwright.config.ts`, `convex/test.setup.ts`, `__tests__/page.test.tsx`, `app/(auth)/__tests__/`, `features/auth/components/__tests__/clerkFakes.ts`, `features/admin/components/__tests__/AdminLoans.test.tsx`, `e2e/` |
| Observability (Sentry error tracking) | [observability.md](observability.md) | `sentry.client.config.ts`, `sentry.server.config.ts`, `sentry.edge.config.ts`, `next.config.ts`, `.env.example` |
| Firebase Cloud Messaging — permission, token, service worker, useFCM hook | [fcm.md](fcm.md) | `lib/fcm.ts`, `lib/useFCM.ts`, `convex/notifications.ts`, `public/firebase-messaging-sw.js` |
| File storage (Convex) — upload URL, uploadToConvex, useUpload hook, one listing per photo, orphan upload sweep | [storage.md](storage.md) | `convex/files.ts`, `convex/crons.ts`, `lib/storage.ts`, `lib/useUpload.ts` |
| Authentication (Clerk) — provider, proxy, custom sign-in/sign-up forms on Clerk's hooks, SSO callback, safe redirects, error messages, roles (Convex), server helpers, tRPC context | [auth.md](auth.md) | `proxy.ts`, `app/layout.tsx`, `app/(auth)/`, `features/auth/`, `components/layout/NavAuth.tsx`, `components/layout/SidebarUser.tsx` |
| DataTable component (TanStack Table v8) — sorting, filtering, pagination, column definitions | [data-table.md](data-table.md) | `components/data-table/DataTable.tsx`, `components/data-table/columns.ts`, `components/data-table/index.ts`, `app/demo/page.tsx`, `app/demo/DemoTable.tsx` |
| URL search-param state (nuqs) — useQueryState, parsers, server cache | [url-state.md](url-state.md) | `app/providers.tsx`, `features/lending/components/ToolBoard.tsx` |
