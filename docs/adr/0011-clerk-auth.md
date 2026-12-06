# ADR 0011 — Clerk for authentication

**Status:** Accepted; the prebuilt `<SignIn>` / `<SignUp>` part is superseded by [0014](0014-custom-auth-forms.md)  
**Date:** 2026-12-05  
**Supersedes:** [0004](0004-firebase-auth.md)  
**Amends:** [0009](0009-convex-backend.md)

> **Note (2026-12-06):** `/login` and `/register` are now LendLoop's own forms on Clerk's `useSignIn()` / `useSignUp()` hooks, to avoid the "Secured by Clerk" branding of the prebuilt components on the free plan. See [ADR 0014](0014-custom-auth-forms.md). The rest of this decision stands, including `<UserButton>` and the `@clerk/ui` theme.

## Context

ADR 0004 chose Firebase Authentication so a web app and an Android app could share one identity provider. Firebase alone has no server session for Next.js, so the template bridged it to NextAuth v5. That meant three moving parts for sign-in: Firebase on the client, NextAuth on the server and a custom JWT provider in Convex. It also meant hand-built login and register forms.

Since then the Android app is gone (ADR 0010) and the backend is Convex (ADR 0009). The cross-platform reason for Firebase no longer applies.

## Decision

Use Clerk for sign-up, sign-in, sessions and user management.

- **Next.js:** `@clerk/nextjs`. `ClerkProvider` in the root layout, `clerkMiddleware` in `proxy.ts`, Clerk's prebuilt `<SignIn>`, `<SignUp>` and `<UserButton>`, and `auth()` / `currentUser()` on the server. The `shadcn` theme from `@clerk/ui` matches the app's look.
- **Convex:** `ConvexProviderWithClerk` passes Clerk tokens to Convex. `convex/auth.config.ts` trusts the Clerk Frontend API (`CLERK_JWT_ISSUER_DOMAIN`) with audience `convex`. Users are keyed by Clerk user id (`users.clerkUserId`).
- **tRPC:** the context reads the Clerk user id.
- **Firebase** stays for push notifications (FCM) only.

## Consequences

**Easier**
- One provider for client, server and Convex. NextAuth and the Firebase Admin SDK are gone.
- Sign-in methods, MFA, email verification and profile management are configured in the Clerk Dashboard, not built.
- Server Components can get a Convex token from Clerk and read Convex as the user, which the NextAuth bridge could not.

**Harder**
- A paid hosted dependency once past Clerk's free tier.
- User records live in Clerk. Convex holds a copy (`users`) that is refreshed on sign-in, not in real time. Profile changes made elsewhere need a Clerk webhook if they must sync immediately.
- Each environment needs its own Clerk keys and a matching `CLERK_JWT_ISSUER_DOMAIN` on its Convex deployment.
- Full sign-in E2E tests need `@clerk/testing` and a Clerk test user.
