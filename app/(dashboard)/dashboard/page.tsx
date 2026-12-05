import { currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { LiveProfileCard } from './LiveProfileCard'
import { profileFromClerkUser } from './profileFromClerkUser'

export default async function DashboardPage() {
  const user = await currentUser()
  if (!user) redirect('/login')

  return (
    <div className="flex flex-1 flex-col gap-6 p-8">
      <div>
        <h1 className="text-3xl font-bold">Welcome back</h1>
        <p className="mt-1 text-muted-foreground">Here is your profile information.</p>
      </div>
      {/* Server-rendered from Clerk; replaced by the live Convex profile once loaded. */}
      <LiveProfileCard fallback={profileFromClerkUser(user)} />
    </div>
  )
}
