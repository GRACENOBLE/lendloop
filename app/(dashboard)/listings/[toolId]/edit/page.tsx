import { currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import type { Id } from '@/convex/_generated/dataModel'
import { isConvexIdShape } from '@/features/lending/ids'
import { EditListing } from '@/features/lending/components/EditListing'
import { PageContainer } from '@/features/lending/components/PageHeader'
import { ToolNotFound } from '@/features/lending/components/ToolNotFound'

export default async function EditListingPage({ params }: { params: Promise<{ toolId: string }> }) {
  const user = await currentUser()
  if (!user) redirect('/login')
  const { toolId } = await params

  return (
    <PageContainer fill className="max-w-2xl">
      {/* No visible title, like the new-listing page. The h1 stays for screen readers. */}
      <h1 className="sr-only">Edit listing</h1>
      {/* A malformed id would make tools.get throw, so it never reaches the query. */}
      {isConvexIdShape(toolId) ? <EditListing toolId={toolId as Id<'tools'>} /> : <ToolNotFound />}
    </PageContainer>
  )
}
