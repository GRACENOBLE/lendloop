'use client'

import { api } from '@/convex/_generated/api'
import type { Role } from '@/convex/users'
import { useSignedInQuery } from '@/features/lending/hooks/useSignedInQuery'

/**
 * The caller's role from `users.me`: undefined while loading, 'user' when signed out.
 * Only for choosing what to show; Convex functions check the role themselves.
 */
export function useRole(): Role | undefined {
  const me = useSignedInQuery(api.users.me, {})
  if (me === undefined) return undefined
  return me?.role ?? 'user'
}
