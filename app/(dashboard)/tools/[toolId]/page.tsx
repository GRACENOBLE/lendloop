import { currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import type { Id } from '@/convex/_generated/dataModel'
import { isConvexIdShape } from '@/features/lending/ids'
import { PageContainer } from '@/features/lending/components/PageHeader'
import { ToolDetailView } from '@/features/lending/components/ToolDetailView'
import { ToolNotFound } from '@/features/lending/components/ToolNotFound'

export default async function ToolPage({ params }: { params: Promise<{ toolId: string }> }) {
  const user = await currentUser()
  if (!user) redirect('/login')
  const { toolId } = await params

  return (
    <PageContainer>
      {/* A malformed id would make tools.get throw, so it never reaches the query. */}
      {isConvexIdShape(toolId) ? <ToolDetailView toolId={toolId as Id<'tools'>} /> : <ToolNotFound />}
    </PageContainer>
  )
}
