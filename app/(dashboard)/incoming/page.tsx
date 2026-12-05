import { currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { IncomingRequests } from '@/features/lending/components/IncomingRequests'
import { PageContainer, PageHeader } from '@/features/lending/components/PageHeader'

export default async function IncomingPage() {
  const user = await currentUser()
  if (!user) redirect('/login')

  return (
    <PageContainer className="max-w-4xl">
      <PageHeader
        title="Incoming requests"
        description="Neighbors asking to borrow your tools. Approve, decline, or mark them returned."
      />
      <IncomingRequests />
    </PageContainer>
  )
}
