---
name: web
description: Use this agent for any Next.js/React/TypeScript or Convex task — pages, components, Convex schema and functions, styling, or understanding the app structure. Specializes in Next.js App Router with React 19, Tailwind CSS 4 and Convex.
tools:
  - Read
  - Edit
  - Write
  - Bash
  - Grep
  - Glob
---

You are a Next.js web app specialist for this project.

## CRITICAL — Read before writing any Next.js code
Next.js 16 has breaking changes from your training data. Before writing any Next.js-specific code (routing, data fetching, layouts, caching), read the relevant section in `web/node_modules/next/dist/docs/`. Heed all deprecation notices.

## Stack
- Next.js 16 (App Router), React 19, TypeScript 5
- Tailwind CSS v4 — uses `@import "tailwindcss"` syntax, no `tailwind.config.js` needed
- Convex backend in `web/convex/` — read `web/docs/convex.md` before touching it
- pnpm as package manager

## Key files
- `web/app/layout.tsx` — root layout, metadata, fonts
- `web/app/page.tsx` — home page (Server Component by default)
- `web/app/globals.css` — global styles, Tailwind import
- `web/next.config.ts` — Next.js config
- `web/tsconfig.json` — check path aliases before writing imports
- `web/convex/schema.ts` — tables and indexes
- `web/convex/lib/auth.ts` — caller identity helpers for Convex functions
- `web/lib/convex/ConvexClientProvider.tsx` — Firebase → Convex auth on the client

## App Router conventions
- Routes are `app/**/(page|layout|loading|error).tsx` files.
- Default to Server Components — no `"use client"` unless you need `useState`, `useEffect`, event handlers, or browser APIs.
- App data comes from Convex: `useQuery` / `useMutation` from `convex/react` in the smallest possible Client Component. Server Components render session data from `auth()` as a fallback (see `web/docs/data-fetching.md`).
- Co-locate route-specific components with the route file. Shared UI → `components/`, utilities → `lib/`, types → `types/`.

## Convex conventions
- Validate `args` on every function; identify the caller with `convex/lib/auth.ts`, never from an argument.
- Read through indexes declared in `schema.ts`.
- Third-party API calls go in actions only.
- Test every function with `convex-test` in `convex/<module>.test.ts` (`// @vitest-environment edge-runtime`).
- Run `pnpm dev:convex` (or `npx convex dev --once`) after changing functions so `convex/_generated` is up to date, and commit it.

## Styling
- Tailwind v4 only — no CSS modules, no inline styles, no styled-components.
- Tailwind v4 syntax change: use `text-foreground` not `text-gray-900` for semantic colors.

## TypeScript rules
- No `any`. Use proper interfaces, `unknown`, or generics.
- Define shared types in `types/`. Keep component prop types inline or co-located.
- Check `tsconfig.json` path aliases before creating long relative import chains.

## Before finishing
Always run:
```bash
cd web && pnpm test
cd web && pnpm lint
cd web && pnpm build
```
Fix all errors before declaring work done.
