import { cookies } from 'next/headers'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { AppSidebar } from '@/components/layout/AppSidebar'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies()
  const sidebarOpen = cookieStore.get('sidebar_state')?.value !== 'false'

  return (
    <SidebarProvider defaultOpen={sidebarOpen} className="flex flex-1">
      <AppSidebar />
      <SidebarInset className="flex flex-col">
        <header className="flex h-12 shrink-0 items-center justify-between border-b px-4">
          <SidebarTrigger />
          <Button asChild size="sm">
            <Link href="/listings/new">List a tool</Link>
          </Button>
        </header>
        <div className="flex flex-1 flex-col">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  )
}
