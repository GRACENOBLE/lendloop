import type { ProfileCardData } from './ProfileCard'

/** The subset of Clerk's `User` the dashboard reads. */
export interface ClerkUserLike {
  id: string
  fullName: string | null
  primaryEmailAddress: { emailAddress: string } | null
}

export function profileFromClerkUser(user: ClerkUserLike): ProfileCardData {
  const email = user.primaryEmailAddress?.emailAddress ?? null
  return {
    uid: user.id,
    email,
    displayName: user.fullName ?? email ?? 'User',
  }
}
