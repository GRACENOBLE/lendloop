import { currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { MyRequests } from '@/features/lending/components/MyRequests'
import { PageContainer, PageHeader } from '@/features/lending/components/PageHeader'

export default async function RequestsPage() {
  const user = await currentUser()
  if (!user) redirect('/login')

  return (
    <PageContainer className="max-w-4xl">
      <PageHeader title="My requests" description="Tools you asked to borrow, and where each request stands." />
      <MyRequests />
    </PageContainer>
  )
}
