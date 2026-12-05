import { currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { AdminOnly } from '@/features/admin/components/AdminOnly'
import { Lenders } from '@/features/admin/components/Lenders'
import { PageContainer } from '@/features/lending/components/PageHeader'

export default async function AdminLendersPage() {
  const user = await currentUser()
  if (!user) redirect('/login')

  // AdminOnly turns non-admins away; users.lenders would refuse them anyway.
  return (
    <PageContainer className="flex max-w-4xl flex-1 flex-col">
      <h1 className="sr-only">Lenders</h1>
      <AdminOnly>
        <Lenders />
      </AdminOnly>
    </PageContainer>
  )
}
