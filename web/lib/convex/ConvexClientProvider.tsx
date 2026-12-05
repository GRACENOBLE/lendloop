'use client'

import { ConvexProviderWithAuth, ConvexReactClient, useConvexAuth, useMutation } from 'convex/react'
import { onIdTokenChanged, type User } from 'firebase/auth'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api } from '@/convex/_generated/api'
import { getFirebaseAuth } from '@/lib/firebase'

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL
if (!convexUrl) {
  throw new Error('NEXT_PUBLIC_CONVEX_URL is not set. Run `pnpm dev:convex` once to create web/.env.local entries.')
}
const convex = new ConvexReactClient(convexUrl)

/**
 * Adapts Firebase Auth to Convex: Convex calls fetchAccessToken whenever it needs a
 * token and receives the signed-in user's Firebase ID token.
 */
export function useFirebaseAuthForConvex() {
  // undefined until Firebase has restored the persisted session
  const [user, setUser] = useState<User | null | undefined>(undefined)

  useEffect(() => onIdTokenChanged(getFirebaseAuth(), setUser), [])

  const fetchAccessToken = useCallback(
    async ({ forceRefreshToken }: { forceRefreshToken: boolean }) =>
      user ? user.getIdToken(forceRefreshToken) : null,
    [user],
  )

  return useMemo(
    () => ({ isLoading: user === undefined, isAuthenticated: !!user, fetchAccessToken }),
    [user, fetchAccessToken],
  )
}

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

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  return (
    <ConvexProviderWithAuth client={convex} useAuth={useFirebaseAuthForConvex}>
      <StoreUserOnSignIn />
      {children}
    </ConvexProviderWithAuth>
  )
}
