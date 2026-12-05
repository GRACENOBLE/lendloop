import { currentUser } from '@clerk/nextjs/server'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import { Button } from '@/components/ui/button'
import { PageContainer, PageHeader } from '@/features/lending/components/PageHeader'
import { ToolBoard } from '@/features/lending/components/ToolBoard'
import { ToolGridSkeleton } from '@/features/lending/components/ToolGrid'

export default async function ToolsPage() {
  const user = await currentUser()
  if (!user) redirect('/login')

  return (
    <PageContainer>
      <PageHeader
        title="The board"
        description="Everything your neighbors are lending. Pick a tool to ask for it."
        action={
          <Button asChild>
            <Link href="/listings/new">List a tool</Link>
          </Button>
        }
      />
      {/* ToolBoard reads ?category= from the URL. */}
      <Suspense fallback={<ToolGridSkeleton />}>
        <ToolBoard />
      </Suspense>
    </PageContainer>
  )
}
