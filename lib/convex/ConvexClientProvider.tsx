'use client'

import { useAuth, useUser } from '@clerk/nextjs'
import { ConvexReactClient, useConvexAuth, useMutation } from 'convex/react'
import { ConvexProviderWithClerk } from 'convex/react-clerk'
import posthog from 'posthog-js'
import { useEffect, useRef, type ReactNode } from 'react'
import { api } from '@/convex/_generated/api'

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL
if (!convexUrl) {
  throw new Error('NEXT_PUBLIC_CONVEX_URL is not set. Run `pnpm dev:convex` once to create .env.local entries.')
}
const convex = new ConvexReactClient(convexUrl)

/** Creates or refreshes the signed-in user's Convex row each time they authenticate. */
export function StoreUserOnSignIn() {
  const { isAuthenticated } = useConvexAuth()
  const storeUser = useMutation(api.users.store)

  useEffect(() => {
    if (!isAuthenticated) return
    storeUser({}).catch((err: unknown) => console.error('Failed to store Convex user:', err))
  }, [isAuthenticated, storeUser])

  return null
}

/** Identifies the Clerk user once when their session becomes available or changes. */
export function IdentifyPostHogUser() {
  const { isLoaded, isSignedIn, user } = useUser()
  const identifiedUserId = useRef<string | null>(null)

  useEffect(() => {
    if (!isLoaded) return

    if (!isSignedIn || !user) {
      identifiedUserId.current = null
      return
    }

    if (identifiedUserId.current === user.id) return

    // Account changes without an intervening sign-out must not share analytics state.
    if (identifiedUserId.current) posthog.reset()

    const email = user.primaryEmailAddress?.emailAddress
    const name = user.fullName?.trim()
    posthog.identify(user.id, {
      ...(email ? { email } : {}),
      ...(name ? { name } : {}),
    })
    identifiedUserId.current = user.id
  }, [isLoaded, isSignedIn, user])

  return null
}

/**
 * Convex client authenticated with the Clerk session. Must render inside ClerkProvider
 * (app/layout.tsx). Convex verifies the token against CLERK_JWT_ISSUER_DOMAIN.
 */
export function ConvexClientProvider({ children }: { children: ReactNode }) {
  return (
    <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
      <IdentifyPostHogUser />
      <StoreUserOnSignIn />
      {children}
    </ConvexProviderWithClerk>
  )
}
