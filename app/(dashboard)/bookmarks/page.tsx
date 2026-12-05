import { currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { MyBookmarks } from '@/features/lending/components/MyBookmarks'
import { PageContainer } from '@/features/lending/components/PageHeader'

export default async function BookmarksPage() {
  const user = await currentUser()
  if (!user) redirect('/login')

  // Full width, all but the padding: the grid takes as many columns as fit.
  return (
    <PageContainer className="max-w-none">
      {/* No visible title, like the board's. The h1 stays for screen readers. */}
      <h1 className="sr-only">My bookmarks</h1>
      <MyBookmarks />
    </PageContainer>
  )
}
