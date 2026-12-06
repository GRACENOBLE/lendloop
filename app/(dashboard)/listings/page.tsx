import { currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { MyListings } from '@/features/lending/components/MyListings'
import { PageContainer } from '@/features/lending/components/PageHeader'

export default async function ListingsPage() {
  const user = await currentUser()
  if (!user) redirect('/login')

  // Full width, all but the padding: the grid takes as many columns as fit.
  return (
    <PageContainer fill className="max-w-none">
      {/* No visible title, like the board's. The h1 stays for screen readers. */}
      <h1 className="sr-only">My listings</h1>
      {/* Listing a tool is the top bar's "List a tool" button. */}
      <MyListings />
    </PageContainer>
  )
}
