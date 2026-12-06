import { currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { MyRequests } from '@/features/lending/components/MyRequests'
import { PageContainer } from '@/features/lending/components/PageHeader'

export default async function RequestsPage() {
  const user = await currentUser()
  if (!user) redirect('/login')

  return (
    <PageContainer fill className="max-w-none">
      {/* No visible title, like the board's. The h1 stays for screen readers. */}
      <h1 className="sr-only">My requests</h1>
      <MyRequests />
    </PageContainer>
  )
}
