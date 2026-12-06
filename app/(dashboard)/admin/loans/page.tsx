import { currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { AdminLoans } from '@/features/admin/components/AdminLoans'
import { PageContainer } from '@/features/lending/components/PageHeader'

export default async function AdminLoansPage() {
  const user = await currentUser()
  if (!user) redirect('/login')

  // Who may see it is Convex's call: AdminLoans shows "Admins only" to anyone else, and
  // admin.allLoans refuses them.
  return (
    <PageContainer fill className="max-w-none">
      {/* No visible title, like the other signed-in pages. The h1 stays for screen readers. */}
      <h1 className="sr-only">All loans</h1>
      <AdminLoans />
    </PageContainer>
  )
}
