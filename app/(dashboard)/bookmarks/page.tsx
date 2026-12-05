import { currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { MyBookmarks } from '@/features/lending/components/MyBookmarks'
import { PageContainer, PageHeader } from '@/features/lending/components/PageHeader'

export default async function BookmarksPage() {
  const user = await currentUser()
  if (!user) redirect('/login')

  // Full width, all but the padding: the grid takes as many columns as fit.
  return (
    <PageContainer className="max-w-none">
      <PageHeader title="My bookmarks" description="Tools you saved to come back to." />
      <MyBookmarks />
    </PageContainer>
  )
}
