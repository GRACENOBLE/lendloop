import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { LiveProfileCard } from './LiveProfileCard'
import type { ProfileCardData } from './ProfileCard'

export default async function DashboardPage() {
  const session = await auth()
  if (!session) redirect('/login')

  // Rendered on the server from the NextAuth session; replaced by the live Convex
  // profile once the client has authenticated with Convex.
  const sessionProfile: ProfileCardData = {
    uid: session.user?.id ?? '',
    email: session.user?.email ?? null,
    displayName: session.user?.name ?? session.user?.email ?? 'User',
  }

  return (
    <div className="flex flex-1 flex-col gap-6 p-8">
      <div>
        <h1 className="text-3xl font-bold">Welcome back</h1>
        <p className="mt-1 text-muted-foreground">Here is your profile information.</p>
      </div>
      <LiveProfileCard fallback={sessionProfile} />
    </div>
  )
}
