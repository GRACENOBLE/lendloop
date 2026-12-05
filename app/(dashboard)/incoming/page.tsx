import { currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { IncomingRequests } from '@/features/lending/components/IncomingRequests'
import { PageContainer } from '@/features/lending/components/PageHeader'

export default async function IncomingPage() {
  const user = await currentUser()
  if (!user) redirect('/login')

  // A full-height flex column, so the empty state can center itself in it.
  return (
    <PageContainer className="flex max-w-4xl flex-1 flex-col">
      {/* No visible title, like the board's. The h1 stays for screen readers. */}
      <h1 className="sr-only">Incoming requests</h1>
      <IncomingRequests />
    </PageContainer>
  )
}
