import { MyBookmarks } from '@/features/lending/components/MyBookmarks'
import { PageContainer } from '@/features/lending/components/PageHeader'
import { requireSignedIn } from '@/features/auth/server'

export default async function BookmarksPage() {
  await requireSignedIn()

  // Full width, all but the padding: the grid takes as many columns as fit.
  return (
    <PageContainer fill className="max-w-none">
      {/* No visible title, like the board's. The h1 stays for screen readers. */}
      <h1 className="sr-only">Saved items</h1>
      <MyBookmarks />
    </PageContainer>
  )
}
