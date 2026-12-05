import { currentUser } from '@clerk/nextjs/server'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import { Button } from '@/components/ui/button'
import { PageContainer } from '@/features/lending/components/PageHeader'
import { ToolBoard } from '@/features/lending/components/ToolBoard'
import { ToolGridSkeleton } from '@/features/lending/components/ToolGrid'

export default async function ToolsPage() {
  const user = await currentUser()
  if (!user) redirect('/login')

  return (
    <PageContainer>
      {/* No visible title: the board speaks for itself. The h1 stays for screen readers. */}
      <div className="flex justify-end">
        <h1 className="sr-only">The board</h1>
        <Button asChild>
          <Link href="/listings/new">List a tool</Link>
        </Button>
      </div>
      {/* ToolBoard reads ?category= from the URL. */}
      <Suspense fallback={<ToolGridSkeleton />}>
        <ToolBoard />
      </Suspense>
    </PageContainer>
  )
}
