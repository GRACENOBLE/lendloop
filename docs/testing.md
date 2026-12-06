---
topic: testing
last_verified: 2026-12-06
sources:
  - package.json
  - vitest.config.ts
  - vitest.setup.ts
  - playwright.config.ts
  - __tests__/page.test.tsx
  - convex/test.setup.ts
  - convex/users.test.ts
  - app/(dashboard)/__tests__/dashboard.test.tsx
  - app/(auth)/__tests__/auth-pages.test.tsx
  - features/auth/components/__tests__/clerkFakes.ts
  - features/auth/components/__tests__/SignInForm.test.tsx
  - features/auth/components/__tests__/SsoCallback.test.tsx
  - components/layout/__tests__/NavAuth.test.tsx
  - lib/useUpload.test.ts
  - e2e/auth.spec.ts
  - e2e/lending.spec.ts
  - e2e/viewport-scale.spec.ts
---

# Testing

## Framework

Vitest + @testing-library/react + jsdom for unit, component and hook tests; `convex-test` for Convex functions; Playwright for E2E.

| Package | Version | Role |
|---|---|---|
| `vitest` | ^4.1.12 | Test runner and assertion library |
| `@testing-library/react` | ^16.3.3 | Component and hook rendering (`render`, `renderHook`) |
| `@testing-library/jest-dom` | ^6.10.0 | DOM matchers (`toBeInTheDocument`, etc.) |
| `@testing-library/user-event` | ^14.6.8 | Simulated user interaction |
| `jsdom` | ^29.1.1 | Browser environment for Node |
| `@vitejs/plugin-react` | ^6.1.2 | JSX transform for Vitest |
| `convex-test` | ^0.0.76 | In-memory Convex backend for function tests |
| `@edge-runtime/vm` | ^5.0.0 | `edge-runtime` Vitest environment used by Convex tests |
| `@playwright/test` | ^1.64.1 | E2E browser tests |

## Commands

```bash
pnpm test          # vitest run — all Vitest tests once (CI)
pnpm test:watch    # vitest — watch mode (TDD inner loop)
pnpm test:ui       # vitest --ui — browser UI
pnpm test:e2e      # playwright test — E2E tests in e2e/
```

## Directory structure

```
__tests__/                         # root-level page tests (page.test.tsx, button.test.tsx, sentry.test.ts)
__mocks__/next/                    # image.tsx, link.tsx — aliased in vitest.config.ts
app/(dashboard)/__tests__/         # tests for a route group's pieces
app/(auth)/__tests__/              # the async auth pages and layout (auth-pages.test.tsx)
components/layout/__tests__/       # tests in a __tests__/ subfolder next to the components
features/<feature>/components/__tests__/   # feature component tests (+ fixtures.ts, clerkFakes.ts)
features/<feature>/*.test.ts       # co-located tests for a feature's pure helpers
lib/useUpload.test.ts              # co-located hook/utility tests
convex/<module>.test.ts            # convex-test tests next to each module
convex/test.setup.ts               # `modules` glob for convex-test
e2e/                               # Playwright specs (auth, lending, viewport-scale)
vitest.config.ts, vitest.setup.ts, playwright.config.ts
```

Tests either sit next to the source file (`foo.test.ts`) or in a `__tests__/` subfolder beside it. Both are used.

## Configuration

`vitest.config.ts`:
```ts
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    globals: true,
    exclude: ['**/node_modules/**', '**/e2e/**'],
    // convex-test must be bundled by Vitest so it can load the Convex runtime.
    server: { deps: { inline: ['convex-test'] } },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
      'next/image': path.resolve(__dirname, './__mocks__/next/image.tsx'),
      'next/link': path.resolve(__dirname, './__mocks__/next/link.tsx'),
    },
  },
})
```

`vitest.setup.ts` imports `@testing-library/jest-dom` and stubs `ResizeObserver`, which jsdom lacks and Radix's popper (tooltips, popovers, selects) calls when its content opens. Components with a tooltip render inside `TooltipProvider` in tests (`render(ui, { wrapper: TooltipProvider })`), as they do in the app.

`next/image` and `next/link` resolve to `__mocks__/next/`, which render plain `<img>` and `<a>` elements.

`playwright.config.ts`: `testDir: './e2e'`, Chromium only, `baseURL: 'http://localhost:3000'`, and a `webServer` that runs `pnpm dev` (reused locally, fresh in CI).

## What to test and where

| Subject | Location | Pattern |
|---|---|---|
| Convex functions | `convex/<module>.test.ts` | `convex-test` against an in-memory backend |
| `lib/` functions and hooks | `lib/foo.test.ts` | Pure unit, or `renderHook` for hooks |
| Client Components (`"use client"`) | Co-located or `__tests__/` | `render` + `screen`; mock `convex/react` and `@clerk/nextjs` |
| Route-level pages | `__tests__/<route>.test.tsx` | Render synchronous pages in jsdom |
| Async Server Components | Extract logic and test that; render the pieces | Full page rendering via Playwright (`e2e/`); small async pages can be awaited and rendered in jsdom with their server APIs mocked (`app/(auth)/__tests__/auth-pages.test.tsx`) |

## Patterns

### Convex function test

See [convex.md](convex.md#testing) for details.

```ts
// @vitest-environment edge-runtime
import { convexTest } from 'convex-test'
import { expect, it } from 'vitest'
import { api } from './_generated/api'
import schema from './schema'
import { modules } from './test.setup'

const alice = {
  subject: 'user_alice', // Clerk user id
  issuer: 'https://test.clerk.accounts.dev',
  email: 'alice@example.com',
  name: 'Alice',
  pictureUrl: 'https://example.com/alice.png',
}

it('store creates the user', async () => {
  const t = convexTest(schema, modules)
  await t.withIdentity(alice).mutation(api.users.store, {})
  const users = await t.run((ctx) => ctx.db.query('users').collect())
  expect(users).toHaveLength(1)
})

it('rejects signed-out callers', async () => {
  const t = convexTest(schema, modules)
  await expect(t.mutation(api.users.store, {})).rejects.toThrow()
})
```

- The `// @vitest-environment edge-runtime` comment must be the first line.
- `modules` (from `convex/test.setup.ts`) globs every `.ts`/`.js` file in `convex/` except `*.d.ts`, `*.test.ts` and `test.setup.ts`.
- `t.withIdentity({...})` simulates a verified Clerk token; a second user is `t.withIdentity({ ...alice, subject: 'user_bob' })`.
- `t.run(ctx => ...)` seeds or reads the database directly.
- Don't mock `ctx.db`.

### Mocking `convex/react` in Client Component and hook tests

```tsx
import { beforeEach, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

const useQuery = vi.hoisted(() => vi.fn())
vi.mock('convex/react', () => ({ useQuery }))

import { LiveProfileCard } from '../dashboard/LiveProfileCard'

beforeEach(() => useQuery.mockReset())

it('shows the Convex profile once loaded', () => {
  useQuery.mockReturnValue({ uid: 'u', email: null, displayName: 'Bob', photoUrl: null })
  render(<LiveProfileCard fallback={{ uid: 'u', email: null, displayName: 'Fallback' }} />)
  expect(screen.getByText('Bob')).toBeInTheDocument()
})
```

`useQuery` returning `undefined` simulates loading; `null` simulates a query that returned null. For mutations, return a mock function from `useMutation` (`lib/useUpload.test.ts`):

```ts
const mocks = vi.hoisted(() => ({ generateUploadUrl: vi.fn() }))
vi.mock('convex/react', () => ({ useMutation: () => mocks.generateUploadUrl }))
```

### Mocking Clerk components

`__tests__/page.test.tsx` renders the home page, whose header uses Clerk's `<Show>` and `<UserButton>`:

```tsx
import { render } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import Home from '../app/page'

vi.mock('@clerk/nextjs', () => ({
  Show: ({ when, children }: { when: string; children: React.ReactNode }) =>
    when === 'signed-out' ? <>{children}</> : null,
  UserButton: () => null,
}))

describe('Home page', () => {
  it('renders without crashing', () => {
    const { container } = render(<Home />)
    expect(container.firstChild).toBeInTheDocument()
  })
})
```

To switch between signed-in and signed-out per test, keep the state in `vi.hoisted` and reset it in `beforeEach` (`components/layout/__tests__/NavAuth.test.tsx`).

### Faking Clerk's signal hooks

The auth forms (`features/auth/components/`) call methods on the `signIn` / `signUp` objects from `useSignIn()` / `useSignUp()`. `features/auth/components/__tests__/clerkFakes.ts` builds stand-ins for them:

| Export | What it does |
|---|---|
| `fakeSignIn()` / `fakeSignUp()` | Objects with the fields the forms read (`status`, `identifier`, `supportedSecondFactors`; `emailAddress`, `unverifiedFields`) as plain properties, and every method (`password`, `sso`, `finalize`, `reset`, `create`, `mfa.*`, `resetPasswordEmailCode.*`, `verifications.*`) as a `vi.fn` resolving `{ error: null }` |
| `finalizeNavigates(resource)` | Makes `finalize` call the `navigate` it was given with an identity `decorateUrl`, as Clerk does |
| `clerkError(code, paramName?, status = 422)` | A Clerk API error, `{ status, errors: [{ code, meta: { paramName } }] }`, to resolve as `{ error }` |
| `pending()` | A promise that never settles, to hold a method in flight (e.g. "Redirecting to Google…") |

```tsx
const mocks = vi.hoisted(() => ({ signIn: null as unknown, replace: vi.fn() }))
vi.mock('@clerk/nextjs', () => ({
  useSignIn: () => ({ signIn: mocks.signIn, errors: {}, fetchStatus: 'idle' }),
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: mocks.replace }) }))

let signIn: FakeSignIn
beforeEach(() => {
  signIn = fakeSignIn()
  mocks.signIn = signIn
})

// A step that moves Clerk's status: set it in the method's implementation.
signIn.password.mockImplementation(async () => {
  signIn.status = 'needs_second_factor'
  signIn.supportedSecondFactors = [{ strategy: 'email_code', safeIdentifier: 'a**@example.com' }]
  return { error: null }
})

// A failure: resolve the error, as Clerk's methods do.
signIn.password.mockResolvedValue({ error: clerkError('form_password_incorrect', 'password') })
```

`SsoCallback.test.tsx` mocks `HandleSSOCallback` with a component that records its `navigateToApp` / `navigateToSignIn` / `navigateToSignUp` props, then calls them.

### Async Server Component pages

`app/(auth)/__tests__/auth-pages.test.tsx` renders the async auth pages in jsdom by awaiting them first (`render(await LoginPage({ searchParams: Promise.resolve({…}) }))`). It mocks `@clerk/nextjs/server`'s `auth`, `next/headers`' `headers` and `next/navigation`'s `redirect` (throwing `NEXT_REDIRECT`, as Next does), and replaces each form with a recorder of the props it receives.

### E2E test

```ts
import { test, expect } from '@playwright/test'

test('redirects /dashboard to /login when signed out', async ({ page }) => {
  await page.goto('/dashboard')
  await expect(page).toHaveURL(/\/login/)
})
```

`e2e/auth.spec.ts` also checks that `/login` and `/register` render LendLoop's forms without "Secured by Clerk", that the links between them keep `redirect_url`, and that "Forgot password?" opens the reset step. Full sign-in flows need `@clerk/testing` and a Clerk test user (not set up).

## TDD mandate

Write a failing test before writing the implementation. `pnpm test:watch` is the inner loop — keep it running while developing.

## Quality gate

All three must pass before committing:

```bash
pnpm test    # no failing tests
pnpm lint    # no ESLint errors
pnpm build   # no TypeScript errors, no build failures
```
