import { currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { NewListingForm } from '@/features/lending/components/NewListingForm'
import { PageContainer, PageHeader } from '@/features/lending/components/PageHeader'

export default async function NewListingPage() {
  const user = await currentUser()
  if (!user) redirect('/login')

  return (
    <PageContainer className="max-w-2xl">
      <PageHeader title="List a tool" description="Tell your neighbors what you can lend." />
      <NewListingForm />
    </PageContainer>
  )
}
