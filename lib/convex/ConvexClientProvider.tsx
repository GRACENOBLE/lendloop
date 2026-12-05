'use client'

import { useAuth } from '@clerk/nextjs'
import { ConvexReactClient, useConvexAuth, useMutation } from 'convex/react'
import { ConvexProviderWithClerk } from 'convex/react-clerk'
import { useEffect, type ReactNode } from 'react'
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

/**
 * Convex client authenticated with the Clerk session. Must render inside ClerkProvider
 * (app/layout.tsx). Convex verifies the token against CLERK_JWT_ISSUER_DOMAIN.
 */
export function ConvexClientProvider({ children }: { children: ReactNode }) {
  return (
    <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
      <StoreUserOnSignIn />
      {children}
    </ConvexProviderWithClerk>
  )
}
