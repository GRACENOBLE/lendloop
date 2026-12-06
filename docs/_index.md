# Web Docs Index

Topic-based documentation for the Next.js web app. Each file covers one concern.
The `docs` agent reads this index first to locate the right file.

| Topic | File | Source files covered |
|---|---|---|
| App Router structure & route conventions | [routing.md](routing.md) | `app/layout.tsx`, `app/page.tsx`, `app/(auth)/`, `app/(dashboard)/`, `proxy.ts`, `next.config.ts` |
| Convex backend — schema, auth, functions, testing | [convex.md](convex.md) | `convex/`, `lib/convex/ConvexClientProvider.tsx` |
| Tool-lending board — tools, loans, public vs signed-in data, routes, sign-in gate, photos, errors, seeding | [lending.md](lending.md) | `convex/tools.ts`, `convex/loans.ts`, `convex/lib/lending.ts`, `convex/seed.ts`, `features/lending/`, `app/(dashboard)/{tools,listings,requests,incoming}/`, `proxy.ts` |
| Data fetching patterns — Convex queries/mutations, session data, tRPC | [data-fetching.md](data-fetching.md) | `convex/users.ts`, `app/(dashboard)/dashboard/`, `lib/trpc/`, `features/lending/hooks/useSignedInQuery.ts` |
| tRPC v11 + React Query v5 — routers, context, client/server usage | [trpc.md](trpc.md) | `server/trpc.ts`, `server/routers/_app.ts`, `lib/trpc/client.tsx`, `lib/trpc/server.ts`, `app/providers.tsx` |
| Styling with Tailwind CSS v4 | [styling.md](styling.md) | `app/globals.css`, `postcss.config.mjs` |
| Component conventions | [components.md](components.md) | `components/ui/`, `components/common/`, `components/layout/`, `components/home/`, `features/` (lending, auth), `lib/utils.ts` |
| Testing patterns — Vitest, convex-test, mocking convex/react and Clerk (incl. faking the signal hooks), Playwright | [testing.md](testing.md) | `vitest.config.ts`, `vitest.setup.ts`, `playwright.config.ts`, `convex/test.setup.ts`, `__tests__/page.test.tsx`, `app/(auth)/__tests__/`, `features/auth/components/__tests__/clerkFakes.ts`, `e2e/` |
| Observability (Sentry error tracking) | [observability.md](observability.md) | `sentry.client.config.ts`, `sentry.server.config.ts`, `sentry.edge.config.ts`, `next.config.ts`, `.env.example` |
| Firebase Cloud Messaging — permission, token, service worker, useFCM hook | [fcm.md](fcm.md) | `lib/fcm.ts`, `lib/useFCM.ts`, `convex/notifications.ts`, `public/firebase-messaging-sw.js` |
| File storage (Convex) — upload URL, uploadToConvex, useUpload hook | [storage.md](storage.md) | `convex/files.ts`, `lib/storage.ts`, `lib/useUpload.ts` |
| Authentication (Clerk) — provider, proxy, custom sign-in/sign-up forms on Clerk's hooks, SSO callback, safe redirects, error messages, server helpers, tRPC context | [auth.md](auth.md) | `proxy.ts`, `app/layout.tsx`, `app/(auth)/`, `features/auth/`, `components/layout/NavAuth.tsx`, `components/layout/SidebarUser.tsx` |
| DataTable component (TanStack Table v8) — sorting, filtering, pagination, column definitions | [data-table.md](data-table.md) | `components/data-table/DataTable.tsx`, `components/data-table/columns.ts`, `components/data-table/index.ts`, `app/demo/page.tsx`, `app/demo/DemoTable.tsx` |
| URL search-param state (nuqs) — useQueryState, parsers, server cache | [url-state.md](url-state.md) | `app/providers.tsx`, `features/lending/components/ToolBoard.tsx` |
