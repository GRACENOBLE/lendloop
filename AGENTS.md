# AGENTS.md

LendLoop — a Next.js 16 + React 19 web app with a Convex backend, all TypeScript. Sign-in is Firebase Authentication.

Everything lives in `web/`. Read `web/AGENTS.md` and the topic docs in `web/docs/` before editing; `web/docs/convex.md` covers the backend.

Claude Code users: see `CLAUDE.md` for the feature workflow and subagents.

---

## Setup

Prerequisites: Node.js 22+, pnpm, a Firebase project. A Convex account is optional for local work.

```bash
cd web
pnpm install
cp .env.example .env.local          # fill in Firebase + AUTH_SECRET
pnpm dev:convex                     # first run: log in and pick a project (or CONVEX_AGENT_MODE=anonymous for a local one)
npx convex env set FIREBASE_PROJECT_ID <your-firebase-project-id>
pnpm dev                            # separate terminal → http://localhost:3000
```

---

## Testing

**TDD is required.** Write failing tests first, then implement.

```bash
cd web
pnpm test         # Vitest: components, hooks, utilities, Convex functions
pnpm test:watch   # watch mode during development
pnpm test:e2e     # Playwright
pnpm lint
pnpm build
```

- Convex functions are tested with **convex-test** against an in-memory backend. Never mock the database.
- Components and hooks use **Vitest + @testing-library/react**, mocking `convex/react` at the boundary.

---

## Code style

### TypeScript / React
- Strict TypeScript — no `any`
- Next.js App Router only — no `pages/` directory
- Server Components by default — `"use client"` only for browser APIs or React hooks
- Tailwind CSS v4 only — no CSS modules, no inline `style={}`

### Convex
- Every function validates its `args`
- Identify the caller from `ctx.auth` via `convex/lib/auth.ts`; never accept a user id from the client as proof of identity
- Query through indexes; no full-table `filter`
- Third-party calls go in `action`s only
- `convex/_generated/` is generated — never edit it by hand

---

## Security

- No hardcoded secrets or credentials anywhere in the codebase
- Never commit `.env` or `.env.local` files
- Every Convex query and mutation that touches user data checks the caller's identity
- No direct user input rendered without sanitization

---

## PR instructions

- Branch from `main` — no direct pushes to `main`
- Before opening a PR, all must pass in `web/`: `pnpm test && pnpm lint && pnpm build`
- No new feature without tests — every Convex function, component, hook and utility ships with tests
- One logical change per PR
- PR title: concise description of what changed, not implementation details
- Commit messages: `type(scope): description`, scope always required — e.g. `feat(web): add loan request mutation`. Types: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`. Scopes: `web` (anything under `web/`, including Convex), `repo` (root-level files). See CONTRIBUTING.md
- Commit each logical change separately as you go; don't batch unrelated changes
