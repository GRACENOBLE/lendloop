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
  - convex/admin.test.ts
  - convex/files.test.ts
  - convex/crons.test.ts
  - convex/automation.test.ts
  - convex/http.test.ts
  - convex/lib/signature.test.ts
  - convex/lib/permissions.test.ts
  - app/(auth)/__tests__/auth-pages.test.tsx
  - features/auth/components/__tests__/clerkFakes.ts
  - features/auth/components/__tests__/SignInForm.test.tsx
  - features/auth/components/__tests__/SsoCallback.test.tsx
  - components/layout/__tests__/NavAuth.test.tsx
  - components/layout/__tests__/AppSidebar.test.tsx
  - features/admin/components/__tests__/AdminLoans.test.tsx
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
__tests__/                         # root-level page tests (page.test.tsx, button.test.tsx, sentry.test.ts, posthog-init.test.ts)
__mocks__/next/                    # image.tsx, link.tsx — aliased in vitest.config.ts
app/(dashboard)/__tests__/         # tests for a route group's pieces
app/(auth)/__tests__/              # the async auth pages and layout (auth-pages.test.tsx)
components/layout/__tests__/       # tests in a __tests__/ subfolder next to the components
features/<feature>/components/__tests__/   # feature component tests (lending, admin, auth; + fixtures.ts, clerkFakes.ts)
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

### Admin callers in Convex tests

Roles live on the `users` row and are set only by `admin.setRole`, an internal mutation (see [convex.md](convex.md#roles-and-permissions)). Store the user first, then call it with `internal`, as `convex/admin.test.ts` does:

```ts
import { api, internal } from './_generated/api'

const dana = { ...alice, subject: 'user_dana', email: 'dana@example.com', name: 'Dana' }

const t = convexTest(schema, modules)
const asDana = t.withIdentity(dana)
await asDana.mutation(api.users.store, {}) // setRole throws not_found without the row
await t.mutation(internal.admin.setRole, { clerkUserId: dana.subject, role: 'admin' })

await asDana.query(api.admin.allLoans, { paginationOpts: { numItems: 10, cursor: null } })
```

- Test both sides of every rule: a regular user gets `forbidden` (`rejects.toThrow(/forbidden/)`), a signed-out caller gets `unauthorized`.
- Pure predicates in `convex/lib/permissions.ts` are unit tested with hand-built `Doc<'users'>` / `Doc<'tools'>` objects, no `convexTest` (`convex/lib/permissions.test.ts`).

### Time, the scheduler and crons in Convex tests

Functions that compare against `Date.now()` or schedule work use fake timers (`convex/files.test.ts`). `vi.setSystemTime` moves both `Date.now()` in the function and the `_creationTime` of what the test creates; `t.finishAllScheduledFunctions(vi.runAllTimers)` runs everything scheduled, including functions scheduled by those functions:

```ts
import { afterEach, beforeEach, vi } from 'vitest'
import { internal } from './_generated/api'
import { ORPHAN_GRACE_MS, SWEEP_BATCH_SIZE } from './files'

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-06-01T00:00:00Z').getTime())
})
afterEach(() => vi.useRealTimers())

it('continues across batches through the scheduler', async () => {
  const t = convexTest(schema, modules)
  await upload(t, SWEEP_BATCH_SIZE * 2 + 5)            // t.run(ctx => ctx.storage.store(new Blob([...])))
  vi.setSystemTime(Date.now() + ORPHAN_GRACE_MS + 1)
  expect(await t.mutation(internal.files.sweepOrphanUploads, {})).toBe(SWEEP_BATCH_SIZE)
  await t.finishAllScheduledFunctions(vi.runAllTimers)
  expect(await fileCount(t)).toBe(0)
})
```

To assert nothing was scheduled, count `_scheduled_functions`: `t.run(async (ctx) => (await ctx.db.system.query('_scheduled_functions').collect()).length)`.

`convex/crons.ts` is tested by its default export, without running anything (`convex/crons.test.ts`):

```ts
import crons from './crons'

expect(crons.isCrons).toBe(true)
expect(Object.values(crons.crons)).toContainEqual({
  name: 'files:sweepOrphanUploads',
  args: [{}],
  schedule: { type: 'interval', hours: 6 },
})
```

The job function itself is tested directly in its module's test file.

A function that scheduled another is found in `_scheduled_functions` by name (`convex/automation.test.ts`):

```ts
import { getFunctionName } from 'convex/server'

const deliver = getFunctionName(internal.automation.deliverLoanEvent)
const jobs = await t.run((ctx) => ctx.db.system.query('_scheduled_functions').collect())
const retry = jobs.find((job) => job.name === deliver && job.args[0].attempt === 2)
expect(retry?.scheduledTime).toBe(NOW + retryDelayMs(1))
```

convex-test advances its clock about 1 ms per transaction, even with fake timers, so stored times (`at`, `_creationTime`) drift from `vi.setSystemTime`. Compare them with `expect.closeTo`:

```ts
const aboutAt = (ms: number) => expect.closeTo(ms, -3) // within ±500 ms
expect(rows[0]).toMatchObject({ status: 'failed', at: aboutAt(NOW) })
```

### HTTP actions, env vars and `fetch` in Convex tests

HTTP routes (`convex/http.ts`) are called with `t.fetch(path, init)`, which returns a `Response` (`convex/http.test.ts`). Env vars that functions read from `process.env` are set with `vi.stubEnv`; an action's outgoing `fetch` is replaced with `vi.stubGlobal` (`convex/automation.test.ts`, `convex/seed.test.ts`). Undo all of them in `afterEach`:

```ts
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  vi.stubEnv('N8N_API_SECRET', API_SECRET)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

// HTTP action, signed as n8n would
const timestamp = Math.floor(NOW / 1000)
const res = await t.fetch('/automation/overdue-loans', {
  method: 'GET',
  headers: { [TIMESTAMP_HEADER]: String(timestamp), [SIGNATURE_HEADER]: await signPayload(API_SECRET, timestamp, '') },
})
expect(res.status).toBe(200)

// Outgoing fetch from an action
const fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 202 }))
vi.stubGlobal('fetch', fetchMock)
await t.action(internal.automation.deliverLoanEvent, { event, attempt: 1 })
const [url, init] = fetchMock.mock.calls[0]
```

- "Not configured": stub the variable to `''` (`vi.stubEnv('N8N_API_SECRET', '')`), or leave it unstubbed.
- Expected `console.warn` / `console.error` are silenced with `vi.spyOn(console, 'error').mockImplementation(() => {})` and asserted with `toHaveBeenCalled()`.
- Web Crypto rejects a zero-length HMAC key (`importKey` throws), so signing code checks for an empty secret before calling it; test that path explicitly (`convex/lib/signature.test.ts`).
- Pure signing helpers are tested against a known vector computed with Node's `crypto.createHmac` (the command is in the test's comment).

### Mocking `convex/react` in Client Component and hook tests

```tsx
import { beforeEach, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

// Route each query by its function name ("loans:myRequests"), so a test can answer several.
const mocks = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  return {
    useConvexAuth: () => ({ isLoading: false, isAuthenticated: true }),
    useQuery: (ref: Parameters<typeof getFunctionName>[0], args: unknown) =>
      mocks.query(getFunctionName(ref), args),
  }
})

import { MyRequests } from '../MyRequests'

beforeEach(() => mocks.query.mockReset())

it('shows skeletons while loading', () => {
  mocks.query.mockReturnValue(undefined)
  render(<MyRequests />)
  expect(mocks.query).toHaveBeenCalledWith('loans:myRequests', {})
  expect(screen.getByTestId('request-list-skeleton')).toBeInTheDocument()
})
```

`useQuery` returning `undefined` simulates loading; `null` simulates a query that returned null. A full `users.me` result is a `UserProfile` (`import type { UserProfile } from '@/convex/users'`) and includes `isAdmin` and `trustedLender`; type the fixture with it (as `AdminLoans.test.tsx`'s `profile()` does) so a new field fails the type check until the fixture catches up. A component that only reads one field can mock just that (`AppSidebar.test.tsx` keeps `{ isAdmin: boolean } | null | undefined` in `vi.hoisted` and flips it per test). For mutations, return a mock function from `useMutation` (`lib/useUpload.test.ts`):

```ts
const mocks = vi.hoisted(() => ({ generateUploadUrl: vi.fn() }))
vi.mock('convex/react', () => ({ useMutation: () => mocks.generateUploadUrl }))
```

When a component uses several functions, route by name with `getFunctionName` from `convex/server` and throw on anything unexpected. For `usePaginatedQuery`, return `{ results, status, isLoading, loadMore }` and record the args, so a test can assert `'skip'` (`features/admin/components/__tests__/AdminLoans.test.tsx`):

```tsx
const mocks = vi.hoisted(() => ({ me: vi.fn(), paginated: vi.fn(), loadMore: vi.fn(), setTrusted: vi.fn() }))
vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  type Ref = Parameters<typeof getFunctionName>[0]
  return {
    useConvexAuth: () => ({ isLoading: false, isAuthenticated: true }),
    useQuery: (ref: Ref, args: unknown) => {
      if (getFunctionName(ref) !== 'users:me') throw new Error('unexpected query')
      return args === 'skip' ? undefined : mocks.me()
    },
    usePaginatedQuery: (ref: Ref, args: unknown, options: unknown) =>
      mocks.paginated(getFunctionName(ref), args, options),
    useMutation: () => mocks.setTrusted,
  }
})

const page = (results: AdminLoan[], status = 'Exhausted') =>
  ({ results, status, isLoading: status.startsWith('Loading'), loadMore: mocks.loadMore })

mocks.me.mockReturnValue({ ...profile, isAdmin: false })
mocks.paginated.mockReturnValue(page([], 'LoadingFirstPage'))
render(<AdminLoans />)
expect(mocks.paginated).toHaveBeenCalledWith('admin:allLoans', 'skip', { initialNumItems: 25 })
```

Statuses to cover: `LoadingFirstPage`, `CanLoadMore` (Load more calls `loadMore`), `LoadingMore`, `Exhausted`. `useConvexAuth` is mocked because `useSignedInQuery` reads it.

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

test('redirects /tools to /login when signed out', async ({ page }) => {
  await page.goto('/tools')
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
