'use client'

import { useQuery } from 'convex/react'
import { api } from '@/convex/_generated/api'
import { ProfileCard, type ProfileCardData } from './ProfileCard'

/**
 * Shows the user's Convex profile, which updates live. Until it loads, or if the
 * user has no Convex identity yet, it shows the server-rendered session data.
 */
export function LiveProfileCard({ fallback }: { fallback: ProfileCardData }) {
  const profile = useQuery(api.users.me)
  return <ProfileCard profile={profile ?? fallback} />
}
