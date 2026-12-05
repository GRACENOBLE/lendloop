import { currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { AdminOnly } from '@/features/admin/components/AdminOnly'
import { AllLoans } from '@/features/admin/components/AllLoans'
import { PageContainer } from '@/features/lending/components/PageHeader'

export default async function AdminLoansPage() {
  const user = await currentUser()
  if (!user) redirect('/login')

  // AdminOnly turns non-admins away; loans.all would refuse them anyway.
  return (
    <PageContainer className="flex max-w-4xl flex-1 flex-col">
      <h1 className="sr-only">All loans</h1>
      <AdminOnly>
        <AllLoans />
      </AdminOnly>
    </PageContainer>
  )
}
