import { MyRequests } from '@/features/lending/components/MyRequests'
import { PageContainer } from '@/features/lending/components/PageHeader'
import { requireSignedIn } from '@/features/auth/server'

export default async function RequestsPage() {
  await requireSignedIn()

  return (
    <PageContainer fill className="max-w-none">
      {/* No visible title, like the board's. The h1 stays for screen readers. */}
      <h1 className="sr-only">My requests</h1>
      <MyRequests />
    </PageContainer>
  )
}
