---
topic: auth
last_verified: 2026-12-08
sources:
  - proxy.ts
  - app/layout.tsx
  - app/(auth)/layout.tsx
  - app/(auth)/login/page.tsx
  - app/(auth)/register/page.tsx
  - app/(auth)/sso-callback/page.tsx
  - app/(auth)/__tests__/auth-pages.test.tsx
  - features/auth/redirects.ts
  - features/auth/server.ts
  - features/auth/errors.ts
  - features/auth/flow.ts
  - features/auth/forms.ts
  - features/auth/hooks/useNavigateAfterAuth.ts
  - features/auth/components/
  - features/auth/components/__tests__/clerkFakes.ts
  - e2e/auth.spec.ts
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

Clerk owns accounts, sessions and the user profile UI. The sign-in and sign-up pages are LendLoop's own forms (`features/auth/`) on Clerk's `useSignIn()` / `useSignUp()` hooks ([ADR 0014](adr/0014-custom-auth-forms.md)); `<UserButton>` and the profile modal are still Clerk's prebuilt UI. The app reads the session from Clerk on the server, and Convex verifies Clerk session tokens for data access.

| Where | How it knows who the user is |
|---|---|
| `proxy.ts` | `clerkMiddleware` — redirects signed-out visitors away from protected routes, and signed-in visitors from `/` to `/tools` |
| Server Components, route handlers | `await auth()` (user id) or `await currentUser()` (full profile) from `@clerk/nextjs/server` |
| Client Components | `useAuth()`, `useUser()`, `<Show>`, `<UserButton />` from `@clerk/nextjs` |
| Convex functions | `ctx.auth.getUserIdentity()` — the Clerk token, verified by Convex (see [convex.md](convex.md#auth)) |
| tRPC | `ctx.userId` from `createTRPCContext` (Clerk `auth()`) |

## Packages

- `@clerk/nextjs` (Core 3) — provider, `useSignIn()` / `useSignUp()` signal hooks, `<HandleSSOCallback>`, `<Show>`, `<UserButton>`, server helpers, middleware
- `@clerk/ui` — the `shadcn` theme for the Clerk UI that remains: `<UserButton>` (home header) and the profile modal (`SidebarUser`'s "Manage account"). Both still show Clerk's branding on the free plan.
- `react-hook-form` + `zod` (`@hookform/resolvers`) — the auth forms' state and client-side validation

## Setup

`.env.local`:

```
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
```

Pull them with `pnpm dlx clerk@latest env pull` once the project is linked to its Clerk application (`pnpm dlx clerk@latest link`), or copy them from the Clerk Dashboard. Never import `CLERK_SECRET_KEY` into client code.

For Convex, activate the **Convex integration** in the Clerk Dashboard on each instance. `ConvexProviderWithClerk` then sends Clerk's session token (its `aud` is `convex`); only without the integration does it ask for a JWT template named `convex`. Either way, add the claims Convex reads the user from in **Configure → Sessions → Customize session token** (or the template's claims). The default session token has no name or email, so `users.store` would save every member as "User" with no email and loan emails would fail with "recipient has no email address":

```json
{
  "aud": "convex",
  "name": "{{user.full_name}}",
  "email": "{{user.primary_email_address}}",
  "picture": "{{user.image_url}}"
}
```

A member stored before the claims were added gets their name on the next sign-in (see `upsertCurrentUser` in [convex.md](convex.md)). Then set the Frontend API URL on each Convex deployment:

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

`app/globals.css` imports `@clerk/ui/themes/shadcn.css` for the theme. `signInUrl` / `signUpUrl`, here and in `clerkMiddleware`'s options (used by `auth.protect()`), point Clerk at the custom pages.

The Clerk Dashboard must match the forms: email address + password (minimum length 15, `PASSWORD_MIN`), email verification code, and Google. See [Adding a sign-in method](#adding-a-sign-in-method).

## Route protection (`proxy.ts`)

```ts
const isProtectedRoute = createRouteMatcher([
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

1. `auth.protect()` redirects a signed-out request to `signInUrl` with the requested URL attached: `/login?redirect_url=<absolute URL>`.
2. The page (`/login`, `/register` or `/sso-callback`) reads it with `destinationFrom(searchParams)` (`features/auth/server.ts`): the first `redirect_url` if repeated, passed through `safeRedirect(redirectUrl, origin)` (`features/auth/redirects.ts`) with the request's origin (`x-forwarded-host` / `x-forwarded-proto` first, then `host`). The result goes to the form as `redirectUrl`, and the user lands back on the exact page, e.g. `/tools/<id>` or `/tools?category=garden`.
3. `DEFAULT_REDIRECT` (`/tools`) applies when there is no usable `redirect_url`, such as the header's plain `/login` link.

`safeRedirect` returns the path with its query and hash, or `/tools` when the value is:
- missing or blank, or unparseable;
- protocol-relative (`//host`, `\\host`) or a same-origin URL whose path starts `//`;
- not `http:` / `https:` (`javascript:`, `data:`, …) or on another origin;
- an auth page: `/login`, `/register`, `/sso-callback` or anything under them (it would loop).

It accepts absolute same-origin URLs (what `auth.protect()` and `signInToBookmarkUrl` send) and relative paths.

`authHref(path, destination)` builds links between the auth pages that keep the destination: `/register?redirect_url=%2Flistings%2Fnew`, or a plain `/register` when the destination is `/tools`. The "Sign up" / "Sign in" links, the Google `redirectCallbackUrl` and the SSO callback's hand-backs all use it.

The bookmark button builds the same kind of link itself: a signed-out click goes to `/login?redirect_url=<origin>/tools/<id>?bookmark=1`, and the tool's page bookmarks it after sign-in (see [lending.md](lending.md#bookmarks)).

`e2e/lending.spec.ts` asserts the `redirect_url` for `/tools/<id>`, `/tools?category=garden`, `/listings`, `/listings/new`, `/requests`, `/incoming` and `/bookmarks`, and for a bookmark clicked on the home page.

## Sign-in and sign-up pages

LendLoop's own forms on Clerk Core 3's signal hooks (`useSignIn()` / `useSignUp()` from `@clerk/nextjs`, returning `{ signIn | signUp, errors, fetchStatus }`; not `@clerk/nextjs/legacy`). Plain routes, every step on the same URL:

| Route | File | Renders |
|---|---|---|
| `/login` | `app/(auth)/login/page.tsx` | `<SignInForm redirectUrl={destination} />` |
| `/register` | `app/(auth)/register/page.tsx` | `<SignUpForm redirectUrl={destination} />` |
| `/sso-callback` | `app/(auth)/sso-callback/page.tsx` | `<SsoCallback redirectUrl={destination} />` |

`app/(auth)/layout.tsx` wraps all three in `AuthShell`. The pages are async Server Components with their own `metadata` titles:

```tsx
export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const destination = await destinationFrom(searchParams)
  const { userId } = await auth()
  if (userId) redirect(destination)
  return <SignInForm redirectUrl={destination} />
}
```

Signed-in visitors to `/login` or `/register` go straight to the destination. `/sso-callback` has no such check: the callback itself activates the session. Sub-paths (`/login/factor-one`, `/login/tasks/*`, …) no longer exist and 404.

### Components (`features/auth/components/`)

| Component | What it is |
|---|---|
| `AuthShell` | Server Component. Two columns from `lg`: a `bg-primary` brand panel (`GlyphField color="#ff6700"` (blaze orange) with the hero's tools (`TOOL_GLYPHS`, `TOOL_CELL_REM`) behind `data-slot="auth-background"`, at `opacity-50` like the hero's, inverted `Logo`, tagline as a `figure`/`blockquote`, not a heading) and the page centred in `max-w-sm`; below `lg` only the form, with a `Logo` above it. Under the form: "By continuing, you agree to our Terms of use and Privacy policy", linking `/terms` and `/privacy`. Each page brings its own `h1`. |
| `AuthParts` | `AuthHeading` (the step's `h1` and a muted line), `FormAlert` (`role="alert"`, form-level error), `OrDivider`, `GoogleButton` ("Continue with Google" / "Redirecting to Google…") |
| `SignInForm` | `"use client"`. Steps: `credentials`, `second-factor`, `reset-email`, `reset-code`, `reset-password` |
| `SignUpForm` | `"use client"`. Steps: `details`, `verify` |
| `EmailCodeStep` | `"use client"`. "Check your email": 6-digit code (`autoComplete="one-time-code"`), Send / Resend with a 30s cooldown (`RESEND_SECONDS`, a `sonner` toast on resend), and a back link. `codeSent={false}` shows "Send code" first. |
| `ResetPasswordSteps` | `"use client"`. `ResetEmailStep` ("Reset your password") and `NewPasswordStep` ("Choose a new password") |
| `SsoCallback` | `"use client"`. "Signing you in…" with a `role="status"` spinner, around Clerk's `<HandleSSOCallback>` |

Forms use react-hook-form with zod schemas from `features/auth/forms.ts`: `emailSchema` (trimmed, required, `z.email`), `newPasswordSchema` (`PASSWORD_MIN` = 15, matching the Clerk Dashboard rule), `codeSchema` (6 digits). Names are optional, trimmed, at most 100 characters.

### Sign-in flow (`SignInForm`)

| Action | Clerk call |
|---|---|
| Email + password | `signIn.password({ emailAddress, password })` |
| Google | `signIn.sso({ strategy: 'oauth_google', redirectUrl, redirectCallbackUrl: authHref('/sso-callback', redirectUrl) })` |
| Second factor | `signIn.mfa.sendEmailCode()`, `signIn.mfa.verifyEmailCode({ code })` |
| Forgot password | `signIn.create({ identifier })`, `signIn.resetPasswordEmailCode.sendCode()`, `.verifyCode({ code })`, `.submitPassword({ password })` |
| Finish | `signIn.finalize({ navigate })` |
| Back / "Use a different account" | `signIn.reset()` |

After each successful step, `signInNextStep(signIn.status, signIn.supportedSecondFactors)` (`features/auth/flow.ts`) decides what comes next:

| `signIn.status` | Next |
|---|---|
| `complete` | `finalize` |
| `needs_second_factor` or `needs_client_trust`, with an `email_code` factor | send the code, show `EmailCodeStep` (the address is the factor's `safeIdentifier`) |
| `needs_new_password` (after the reset code) | `NewPasswordStep` |
| anything else | `UNSUPPORTED_SIGN_IN`: "This account needs an extra sign-in step that LendLoop doesn't support yet…" |

On first render, a sign-in that is already waiting for an email code (handed back by the SSO callback) opens on the code step with `codeSent={false}`.

### Sign-up flow (`SignUpForm`)

| Action | Clerk call |
|---|---|
| Details | `signUp.password({ emailAddress, password, firstName?, lastName? })` (names only when filled) |
| Google | `signUp.sso({ … })`, same arguments as sign-in |
| Verify email | `signUp.verifications.sendEmailCode()`, `signUp.verifications.verifyEmailCode({ code })` |
| Finish | `signUp.finalize({ navigate })` |
| "Use a different email" | `signUp.reset()` |

`signUpNextStep(signUp.status, signUp.unverifiedFields)`: `complete` → finalize; `missing_requirements` with `email_address` unverified → send the code and show `EmailCodeStep`; anything else → `UNSUPPORTED_SIGN_UP`.

The form has `<div id="clerk-captcha" />` above the submit button, where Clerk mounts its bot-protection challenge when the instance turns it on. `<HandleSSOCallback>` renders its own mount for Google sign-ups.

### Finishing: `finalize({ navigate })`

`useNavigateAfterAuth(destination)` (`features/auth/hooks/`) returns `navigateAfterAuth(destination, { replace: router.replace })` (`features/auth/flow.ts`), the `navigate` callback Clerk calls just before it activates the session:

```ts
export function navigateAfterAuth(destination: string, { replace, assign = (url) => window.location.assign(url) }: Navigation) {
  return async ({ decorateUrl }: { decorateUrl: (url: string) => string }) => {
    const url = decorateUrl(destination)
    if (/^https?:\/\//i.test(url)) assign(url)   // Clerk's Safari cookie refresh: full page load
    else replace(url)
  }
}
```

Every Clerk method is called through `attempt(() => signIn.password(…))`, which returns the `{ error }` the method resolved, or the error it threw (e.g. `resetPasswordEmailCode.sendCode()` without a sign-in), or `null`.

### SSO callback (`SsoCallback`)

Google returns to `/sso-callback?redirect_url=…`. `<HandleSSOCallback>` works out what the attempt needs:

```tsx
<HandleSSOCallback
  navigateToApp={navigateAfterAuth(redirectUrl, { replace })}
  navigateToSignIn={() => replace(authHref('/login', redirectUrl))}
  navigateToSignUp={() => replace(authHref('/register', redirectUrl))}
/>
```

### Error messages (`features/auth/errors.ts`)

`authErrors(error, flow)` (`flow` is `'sign-in' | 'sign-up' | 'reset'`) turns a Clerk error into `{ fields, global }`: per-field messages keyed by `emailAddress | password | code | firstName | lastName`, and at most one form-level message. `applyAuthErrors(form.setError, errors, formFields)` (`forms.ts`) puts field messages on the form's fields and returns the rest for `FormAlert`; `errorSummary(errors)` gives one message where there are no fields (Google button, a failed first code send).

| Clerk code | Message (`MESSAGES`) | Where |
|---|---|---|
| `form_password_incorrect`, `form_identifier_not_found`, `strategy_for_user_invalid` | `credentials` ("That email and password don't match."); `resetUnavailable` in the reset flow | form |
| `form_identifier_exists` | `emailTaken` | email |
| `form_password_pwned` | `breachedSignIn` (points to "Forgot password?") on sign-in, `breached` otherwise | password |
| `form_password_length_too_short` | `shortPassword` | password |
| `form_password_not_strong_enough`, `form_password_validation_failed`, `form_password_size_in_bytes_exceeded` | `weakPassword` | password |
| `form_code_incorrect` / `verification_expired` / `verification_failed` | `wrongCode` / `expiredCode` / `tooManyCodes` | code |
| `form_param_format_invalid`, `form_param_value_invalid` on the email | `invalidEmail` | email |
| `too_many_requests`, or HTTP status 429 | `rateLimited` | form |
| `user_locked` | `locked` | form |
| `captcha_invalid`, `captcha_unavailable`, `captcha_missing_token` | `captcha` | form |
| `session_exists`, `identifier_already_signed_in` | `alreadySignedIn` | form |
| `factor_not_found` (reset flow) | `noPassword` ("Try “Continue with Google”") | form |

Other codes use Clerk's `longMessage` (then `message`) on the field named by `meta.paramName`, or Clerk's `longMessage` as the form message; with nothing usable, `generic`.

### Not supported

The forms handle exactly what the Clerk Dashboard has enabled: email + password, email verification code, and Google. Not handled:

- other second factors: TOTP, SMS, backup codes; passkeys;
- `needs_first_factor`, `needs_protect_check` and other statuses (shown as the unsupported message);
- session tasks (Clerk's `/login/tasks/*` pages are gone);
- resuming a sign-up after a page reload (the form starts at the details step).

### Adding a sign-in method

Which methods Clerk accepts is set in the Clerk Dashboard, but the forms only offer the ones coded here. To add one (another OAuth provider, phone, passkeys, a second factor):

1. Enable it in the Clerk Dashboard.
2. Add the UI and the Clerk calls to `SignInForm` / `SignUpForm` (e.g. another `sso({ strategy: 'oauth_<provider>' })` button), any new status to `signInNextStep` / `signUpNextStep`, and its error codes to `errors.ts`.
3. Extend `clerkFakes.ts` and the form tests.

Enabling a method in the Dashboard without step 2 leaves users who need it on the unsupported message.

## Signed-in UI

`<UserButton>` and the profile modal (`openUserProfile()`) below are Clerk's prebuilt UI, themed by `@clerk/ui`, and still show Clerk's branding on the free plan.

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

`currentUser()` calls Clerk's API, so the page waits on the network before it renders. Only Settings uses it, for the name and email it shows. A page that only needs someone signed in calls `requireSignedIn()` (`features/auth/server.ts`) instead: it reads the session with `auth()`, with no API call, and redirects to `/login` without one. Every other `(dashboard)` page does this.

```tsx
import { requireSignedIn } from '@/features/auth/server'

export default async function ListingsPage() {
  await requireSignedIn()
  // …
}
```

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
- Auth forms: `features/auth/components/__tests__/` mocks `useSignIn` / `useSignUp` to return fakes of the signal objects from `clerkFakes.ts` (`fakeSignIn`, `fakeSignUp`, `finalizeNavigates`, `clerkError`, `pending`); see [testing.md](testing.md#faking-clerks-signal-hooks). `SsoCallback.test.tsx` mocks `HandleSSOCallback` to capture its `navigateTo*` props. `AuthShell.test.tsx` mocks `GlyphField`.
- Pure helpers: `features/auth/{redirects,errors,flow,forms}.test.ts` and `hooks/useNavigateAfterAuth.test.ts`.
- Pages: `app/(auth)/__tests__/auth-pages.test.tsx` awaits the async pages with `auth`, `redirect` and `headers` mocked and the forms replaced by recorders, checking the `redirectUrl` each form gets (default, absolute same-origin, first of several, other origin, forwarded headers), the signed-in redirect, and the layout.
- tRPC: mock `@clerk/nextjs/server`'s `auth` to resolve `{ userId }` — see `server/routers/__tests__/auth.test.ts`.
- Convex functions: `t.withIdentity({ subject: 'user_123', ... })` simulates a verified Clerk token. For an admin, store the user and run `internal.admin.setRole` ([testing.md](testing.md#admin-callers-in-convex-tests)).
- E2E: `e2e/auth.spec.ts` checks the auth guard, that `/login` and `/register` render LendLoop's forms with no "Secured by Clerk", that the links between them keep `redirect_url`, and that "Forgot password?" opens the reset step. `e2e/lending.spec.ts` checks the `redirect_url` per route. Full sign-in flows need `@clerk/testing` and a Clerk test user.
