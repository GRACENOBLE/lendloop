import { currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import { PageContainer } from '@/features/lending/components/PageHeader'
import { ToolBoard } from '@/features/lending/components/ToolBoard'
import { ToolGridSkeleton } from '@/features/lending/components/ToolGrid'

export default async function ToolsPage() {
  const user = await currentUser()
  if (!user) redirect('/login')

  // Full width, all but the padding: the grid takes as many columns as fit.
  return (
    <PageContainer fill className="max-w-none">
      {/* No visible title: the board speaks for itself. The h1 stays for screen readers. */}
      <h1 className="sr-only">The board</h1>
      {/* ToolBoard reads ?category= from the URL. */}
      <Suspense fallback={<ToolGridSkeleton />}>
        <ToolBoard />
      </Suspense>
    </PageContainer>
  )
}
