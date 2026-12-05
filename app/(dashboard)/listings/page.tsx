import { currentUser } from '@clerk/nextjs/server'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { MyListings } from '@/features/lending/components/MyListings'
import { PageContainer, PageHeader } from '@/features/lending/components/PageHeader'

export default async function ListingsPage() {
  const user = await currentUser()
  if (!user) redirect('/login')

  // Full width, all but the padding: the grid takes as many columns as fit.
  return (
    <PageContainer className="max-w-none">
      <PageHeader
        title="My listings"
        description="The tools you lend, and how many requests are waiting on you."
        action={
          <Button asChild>
            <Link href="/listings/new">List a tool</Link>
          </Button>
        }
      />
      <MyListings />
    </PageContainer>
  )
}
