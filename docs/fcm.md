---
topic: fcm
last_verified: 2026-12-05
sources:
  - lib/fcm.ts
  - lib/useFCM.ts
  - lib/useFCM.test.ts
  - convex/notifications.ts
  - public/firebase-messaging-sw.js
  - lib/fcm.test.ts
---

# Firebase Cloud Messaging (FCM) — Web

Enables browser push notifications via the Firebase JS SDK. Works in foreground (tab open) and background (tab closed, via service worker).

Firebase is used only for push. Sign-in is Clerk (see [auth.md](auth.md)); the FCM token is tied to the Convex user that Clerk authenticates.

## Environment variables

Add these to `.env.local` (never commit real values):

```
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
NEXT_PUBLIC_FIREBASE_VAPID_KEY=
```

Obtain the web app config from **Firebase Console → Project Settings → General → Your apps**. Obtain the VAPID key from **Firebase Console → Project Settings → Cloud Messaging → Web Push certificates**.

## lib/fcm.ts

Pure utility module. Must only be imported in Client Components (`"use client"`).

```ts
// Request notification permission and obtain the FCM registration token.
// Returns null if the browser does not support notifications or if the
// user denies the permission prompt.
requestPermissionAndGetToken(): Promise<string | null>

// Subscribe to foreground messages. Returns an unsubscribe function.
// Call the returned function in the component's cleanup.
onForegroundMessage(handler: (payload: MessagePayload) => void): () => void
```

`requestPermissionAndGetToken` registers `public/firebase-messaging-sw.js` as a service worker before calling `getToken`, so the service worker is ready before the FCM token is obtained.

Firebase app initialisation is lazy and idempotent: `getApps().length > 0` check prevents re-initialising on hot reloads.

## lib/useFCM.ts

Client hook. Once the user is signed in to Convex, it requests permission, gets the FCM token, and saves it with the `api.notifications.registerFcmToken` mutation:

```ts
useFCM({ onMessage?: (payload: MessagePayload) => void }): void
```

- Registration waits for `useConvexAuth().isAuthenticated`, so the permission prompt never appears to signed-out visitors. It runs again whenever the user signs in, so a shared browser's token moves to whoever signed in last.
- `onMessage`: called for each foreground message while the component is mounted. This works signed in or not.
- Registration failures are logged, never thrown.

Must be rendered inside `ConvexClientProvider` (already in `app/providers.tsx`). Example, in an auth-protected layout:
```tsx
'use client'
import { useFCM } from '@/lib/useFCM'

export function NotificationListener() {
  useFCM({ onMessage: (payload) => console.log('FCM foreground:', payload) })
  return null
}
```

## convex/notifications.ts

`registerFcmToken({ token, platform })` (mutation, auth required) upserts the token in the `fcmTokens` table against the caller's `users` row, creating that row if needed. A token is unique: registering it again moves it to the current caller. `users.deleteMe` removes a user's tokens.

Sending notifications is not built yet. Add it as a Convex action that reads `fcmTokens` and calls the FCM HTTP v1 API with a service account.

## public/firebase-messaging-sw.js

Service worker for background messages (tab closed or not focused). Loaded by `requestPermissionAndGetToken` automatically.

The service worker receives the Firebase config from the page via `postMessage` with `{ type: 'FIREBASE_CONFIG', config: { ... } }`. Send this immediately after registering the worker:

```ts
const reg = await navigator.serviceWorker.register('/firebase-messaging-sw.js')
reg.active?.postMessage({ type: 'FIREBASE_CONFIG', config: firebaseConfig })
```

## Testing

Tests for `lib/fcm.ts` live in `lib/fcm.test.ts` (Vitest, jsdom). Both `firebase/app` and `firebase/messaging` are fully mocked with `vi.mock` + `vi.hoisted()`.

Covered paths:
- Returns `null` when `Notification` is absent from `window`
- Returns `null` when the user denies permission
- Returns the FCM token on success (verifies `getToken` is called with the service worker registration)
- `onForegroundMessage` registers the handler and returns the unsubscribe function

`lib/useFCM.test.ts` mocks `lib/fcm` and `convex/react` to cover: waiting for sign-in, no token, successful registration, unmount before the token arrives, logged failures, and foreground subscribe/unsubscribe. `convex/notifications.test.ts` covers the mutation with `convex-test`.
