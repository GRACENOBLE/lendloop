# ADR 0014 — Custom sign-in and sign-up forms on Clerk's hooks

**Status:** Accepted  
**Date:** 2026-12-06  
**Supersedes (in part):** [0011](0011-clerk-auth.md) — the use of Clerk's prebuilt `<SignIn>` and `<SignUp>` only

## Context

ADR 0011 put Clerk's prebuilt `<SignIn>` and `<SignUp>` on `/login` and `/register` (optional catch-all routes, themed with `@clerk/ui`'s `shadcn` theme). Those components show a "Secured by Clerk" footer unless the Clerk application is on a paid plan. The pages also only looked as much like LendLoop as the theme's variables allowed.

Two options:
- Pay for a Clerk plan that removes the branding and keep the prebuilt pages.
- Build LendLoop's own forms on Clerk's headless API, which has no branding on any plan.

## Decision

Build the sign-in, sign-up and SSO callback pages as LendLoop components (`features/auth/`) on Clerk Core 3's signal hooks, `useSignIn()` and `useSignUp()` from `@clerk/nextjs` (not the `@clerk/nextjs/legacy` hooks).

- **Routes:** plain `app/(auth)/login/page.tsx`, `register/page.tsx` and `sso-callback/page.tsx` replace the optional catch-alls. They share a split-screen `AuthShell` layout. Signed-in visitors to `/login` or `/register` are redirected to their destination.
- **Sign-in:** email and password (`signIn.password`), Google (`signIn.sso`, returning through `/sso-callback`), an emailed code when Clerk answers `needs_second_factor` or `needs_client_trust`, and forgot password (`signIn.resetPasswordEmailCode`).
- **Sign-up:** email and password with optional names (`signUp.password`), Clerk's captcha mount (`<div id="clerk-captcha" />`), Google, and the emailed verification code.
- **SSO callback:** Clerk's `<HandleSSOCallback>`.
- **Redirects:** `redirect_url` is checked by our own `safeRedirect` (same origin, not an auth page, default `/tools`), since the prebuilt components no longer do it.
- **Errors:** Clerk error codes are mapped to LendLoop's own messages (`features/auth/errors.ts`).
- `<UserButton>` and the profile modal (`openUserProfile()`) stay Clerk's prebuilt UI, so `@clerk/ui` and its `shadcn` theme stay for them.

## Consequences

**Easier**
- No "Secured by Clerk" on the sign-in and sign-up pages, on any Clerk plan.
- Full control of layout, copy and error messages; the pages use the app's own `Form`, `Input` and `Button`.
- The flows are unit tested against fakes of the signal objects (`features/auth/components/__tests__/clerkFakes.ts`).

**Harder**
- Sign-in methods are no longer Dashboard-only. Enabling a new method in the Clerk Dashboard (a new OAuth provider, phone, passkeys, …) needs code in the forms too. The forms support exactly email + password, email code and Google.
- Not handled, shown as an "unsupported" message instead: other second factors (TOTP, SMS, backup codes), passkeys, `needs_first_factor`, `needs_protect_check`, and session tasks (the prebuilt `/login/tasks/*` routes now 404). A sign-up in progress isn't resumed after a page reload.
- Redirect safety, captcha placement and the post-auth navigation (`finalize({ navigate })` with `decorateUrl`) are ours to maintain against Clerk changes.
- `<UserButton>` and the profile modal still show Clerk's branding on the free plan.
