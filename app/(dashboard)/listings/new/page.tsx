import { currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { ListingForm } from '@/features/lending/components/ListingForm'
import { PageContainer } from '@/features/lending/components/PageHeader'

export default async function NewListingPage() {
  const user = await currentUser()
  if (!user) redirect('/login')

  return (
    <PageContainer className="max-w-2xl">
      {/* No visible title, like the board's. The h1 stays for screen readers. */}
      <h1 className="sr-only">List a tool</h1>
      <ListingForm />
    </PageContainer>
  )
}
