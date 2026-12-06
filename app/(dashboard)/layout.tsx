import { cookies } from 'next/headers'
import Link from 'next/link'
import { Suspense } from 'react'
import { AppSidebar } from '@/components/layout/AppSidebar'
import { HeaderCrumbs } from '@/components/layout/HeaderCrumbs'
import { AppScroll } from '@/components/layout/SmoothScroll'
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
        {/* Three columns: the toggle (and on some pages a breadcrumb), the search and filter centered in the middle (on
            phones it takes the room left over), and "List a tool" at the end. */}
        <header className="grid h-14 shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 bg-background px-4 md:grid-cols-[1fr_minmax(0,36rem)_1fr] md:rounded-t-2xl">
          {/* Folds the sidebar to its icon rail on desktop, opens it as a sheet on phones.
              Beside it, on pages that have one, the breadcrumb (in place of the search). */}
          <div className="flex min-w-0 items-center gap-2 justify-self-start">
            <SidebarTrigger className="-ml-1" />
            <HeaderCrumbs />
          </div>
          {/* Searches and filters the board from any page. It reads the URL, so it needs Suspense. */}
          <Suspense fallback={<div className="h-9 w-full rounded-lg bg-muted" />}>
            <HeaderToolSearch />
          </Suspense>
          {/* Pinned to the last column: on pages where the search renders nothing, it
              would otherwise move up into the middle one. */}
          <Button asChild size="sm" className="col-start-3 justify-self-end">
            <Link href="/listings/new">List a tool</Link>
          </Button>
        </header>
        {/* The scrolling content, smooth-scrolled by its own Lenis instance (AppScroll):
            the frame is pinned, so the document never scrolls. */}
        <AppScroll className="flex-1">{children}</AppScroll>
      </SidebarInset>
    </SidebarProvider>
  )
}
