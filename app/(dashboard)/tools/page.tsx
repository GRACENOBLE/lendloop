import { Suspense } from 'react'
import { PageContainer } from '@/features/lending/components/PageHeader'
import { ToolBoard } from '@/features/lending/components/ToolBoard'
import { ToolGridSkeleton } from '@/features/lending/components/ToolGrid'
import { requireSignedIn } from '@/features/auth/server'

export default async function ToolsPage() {
  await requireSignedIn()

  // Full width, all but the padding: the grid takes as many columns as fit.
  return (
    <PageContainer fill className="max-w-none">
      {/* No visible title: the board speaks for itself. The h1 stays for screen readers. */}
      <h1 className="sr-only">Tools</h1>
      {/* ToolBoard reads ?category= from the URL. */}
      <Suspense fallback={<ToolGridSkeleton />}>
        <ToolBoard />
      </Suspense>
    </PageContainer>
  )
}
