import { currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { MyBookmarks } from '@/features/lending/components/MyBookmarks'
import { PageContainer, PageHeader } from '@/features/lending/components/PageHeader'

export default async function BookmarksPage() {
  const user = await currentUser()
  if (!user) redirect('/login')

  return (
    <PageContainer>
      <PageHeader title="My bookmarks" description="Tools you saved to come back to." />
      <MyBookmarks />
    </PageContainer>
  )
}
