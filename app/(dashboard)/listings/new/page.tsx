import { NewListingForm } from '@/features/lending/components/NewListingForm'
import { PageContainer } from '@/features/lending/components/PageHeader'
import { requireSignedIn } from '@/features/auth/server'

export default async function NewListingPage() {
  await requireSignedIn()

  return (
    <PageContainer className="max-w-2xl">
      {/* No visible title, like the board's. The h1 stays for screen readers. */}
      <h1 className="sr-only">List a tool</h1>
      <NewListingForm />
    </PageContainer>
  )
}
