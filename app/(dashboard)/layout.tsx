import { cookies } from 'next/headers'
import Link from 'next/link'
import { Suspense } from 'react'
import { AppSidebar } from '@/components/layout/AppSidebar'
import { Button } from '@/components/ui/button'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { HeaderToolSearch } from '@/features/lending/components/HeaderToolSearch'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies()
  const sidebarOpen = cookieStore.get('sidebar_state')?.value !== 'false'

  return (
    // Inset layout, after Gigz: a grey frame holds the transparent sidebar, and from md
    // up the page is a white, rounded card inset from the edges (on phones it is
    // full-bleed). The frame is pinned to the screen and the card's content scrolls
    // inside it, under the header.
    <SidebarProvider defaultOpen={sidebarOpen} className="flex h-svh overflow-hidden has-data-[variant=inset]:bg-muted">
      <AppSidebar />
      {/* Collapsed, the inset variant adds a left margin that widens the grey strip past
          the icon rail and pushes the icons off center; drop it so the strip is the rail. */}
      <SidebarInset className="flex min-h-0 min-w-0 flex-col overflow-hidden bg-background md:peer-data-[variant=inset]:rounded-2xl md:peer-data-[variant=inset]:shadow-none md:peer-data-[variant=inset]:peer-data-[state=collapsed]:ml-0">
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 bg-background px-4 md:rounded-t-2xl">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {/* Folds the sidebar to its icon rail on desktop, opens it as a sheet on phones. */}
            <SidebarTrigger className="-ml-1 shrink-0" />
            {/* Searches the board from any page. It reads ?q=, so it needs Suspense. */}
            <Suspense fallback={<div className="h-9 w-full max-w-md rounded-lg bg-muted" />}>
              <HeaderToolSearch className="max-w-md" />
            </Suspense>
          </div>
          <Button asChild size="sm" className="shrink-0">
            <Link href="/listings/new">List a tool</Link>
          </Button>
        </header>
        {/* The scrolling content: a plain overflow box. data-lenis-prevent hands the wheel
            to it, since Lenis smooths only the document (the public pages). */}
        <div data-app-scroll="" data-lenis-prevent="" className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
