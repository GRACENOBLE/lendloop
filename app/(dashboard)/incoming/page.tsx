import { IncomingRequests } from '@/features/lending/components/IncomingRequests'
import { PageContainer } from '@/features/lending/components/PageHeader'
import { requireSignedIn } from '@/features/auth/server'

export default async function IncomingPage() {
  await requireSignedIn()

  // A full-height flex column, so the empty state can center itself in it.
  return (
    <PageContainer fill className="max-w-none">
      {/* No visible title, like the board's. The h1 stays for screen readers. */}
      <h1 className="sr-only">Incoming requests</h1>
      <IncomingRequests />
    </PageContainer>
  )
}
