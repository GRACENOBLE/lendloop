'use client'

import {
  ArrowDataTransferHorizontalIcon,
  Bookmark01Icon,
  GridViewIcon,
  InboxIcon,
  PackageIcon,
  SentIcon,
  Settings01Icon,
} from '@hugeicons/core-free-icons'
import { useQuery } from 'convex/react'
import Link, { useLinkStatus } from 'next/link'
import { usePathname } from 'next/navigation'
import { Icon, type IconData } from '@/components/common/Icon'
import { LogoMark } from '@/components/common/Logo'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
} from '@/components/ui/sidebar'
import { api } from '@/convex/_generated/api'
import { cn } from '@/lib/utils'
import { SidebarUser } from './SidebarUser'

type NavGroup = 'lending' | 'account' | 'admin'

/** The sidebar's group headings, also the first crumb in the top bar's breadcrumb. */
export const groupLabels: Record<NavGroup, string> = { lending: 'Lending', account: 'Account', admin: 'Admin' }

export const navItems: { title: string; url: string; icon: IconData; group: NavGroup }[] = [
  { title: 'Tools', url: '/tools', icon: GridViewIcon, group: 'lending' },
  { title: 'My listings', url: '/listings', icon: PackageIcon, group: 'lending' },
  { title: 'My requests', url: '/requests', icon: SentIcon, group: 'lending' },
  { title: 'Saved items', url: '/bookmarks', icon: Bookmark01Icon, group: 'lending' },
  { title: 'Incoming requests', url: '/incoming', icon: InboxIcon, group: 'lending' },
  { title: 'Settings', url: '/settings', icon: Settings01Icon, group: 'account' },
  // Shown to admins only (AdminNav); the pages and functions check the role themselves.
  { title: 'All loans', url: '/admin/loans', icon: ArrowDataTransferHorizontalIcon, group: 'admin' },
]

/**
 * Inside a nav link: marks it `data-pending` from the click until its page arrives, so CSS
 * can light the item at once. Next's prefetching makes most page changes instant in
 * production, but not in development, nor before a prefetch finishes on a slow network.
 */
function PendingMark() {
  const { pending } = useLinkStatus()
  return pending ? <span data-pending hidden /> : null
}

/** True on the item's page and the pages under it (/tools/<id> keeps Tools lit). */
export function isActivePath(pathname: string, url: string) {
  return pathname === url || pathname.startsWith(`${url}/`)
}

function NavMenu({ group }: { group: NavGroup }) {
  const pathname = usePathname()
  return (
    // shadcn stacks the buttons flush, so a hovered row's chip runs into the selected
    // one's. Space them, a little more for the icon squares on the rail.
    <SidebarMenu className="gap-1 group-data-[collapsible=icon]:gap-2">
      {navItems
        .filter((item) => item.group === group)
        .map((item) => (
          <SidebarMenuItem key={item.url}>
            {/* On the grey frame the default accent is barely visible, so the current
                page is a white chip. On the rail the tooltip names the icon. A clicked
                item takes the chip at once, before its page answers, and the current
                page's item lets go of it meanwhile (PendingMark), so only one is lit. */}
            <SidebarMenuButton
              asChild
              isActive={isActivePath(pathname, item.url)}
              tooltip={item.title}
              className={cn(
                'hover:bg-background/60 data-active:bg-background data-active:text-foreground',
                'has-[[data-pending]]:bg-background has-[[data-pending]]:font-medium has-[[data-pending]]:text-foreground',
                'group-has-[[data-pending]]/nav:data-active:not-has-[[data-pending]]:bg-transparent group-has-[[data-pending]]/nav:data-active:not-has-[[data-pending]]:font-normal',
              )}
            >
              <Link href={item.url}>
                <Icon icon={item.icon} />
                <span>{item.title}</span>
                <PendingMark />
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ))}
    </SidebarMenu>
  )
}

/** Only on the icon rail, where the group labels hide: a rule where the next group starts. */
function RailDivider() {
  return (
    <SidebarGroup aria-hidden="true" className="hidden py-0 group-data-[collapsible=icon]:flex">
      <SidebarSeparator className="mx-0 data-horizontal:w-8" />
    </SidebarGroup>
  )
}

/**
 * The Admin group, for admins only (`users.me`'s `isAdmin`). Hidden while loading and
 * when signed out. Hiding it is only tidiness: `/admin/loans` and `admin.*` check the
 * role on their own.
 */
function AdminNav() {
  const me = useQuery(api.users.me)
  if (!me?.isAdmin) return null
  return (
    <>
      <RailDivider />
      <SidebarGroup>
        <SidebarGroupLabel>{groupLabels.admin}</SidebarGroupLabel>
        <SidebarGroupContent>
          <NavMenu group="admin" />
        </SidebarGroupContent>
      </SidebarGroup>
    </>
  )
}

/**
 * The signed-in sidebar, after Gigz's: inset on a grey frame (its panel is transparent;
 * the page is the white card beside it, see app/(dashboard)/layout.tsx). The header's
 * toggle (or ⌘/Ctrl+B) folds it to an icon rail rather than hiding it; on the rail only
 * the logo mark shows and each item names itself in a tooltip. On phones it opens as a
 * sheet.
 */
export function AppSidebar() {
  return (
    <Sidebar variant="inset" collapsible="icon" className="[&_[data-slot=sidebar-inner]]:bg-transparent">
      <SidebarHeader className="min-h-14 flex-row items-center pt-0">
        {/* The mark and wordmark lead to the board, the signed-in home (/ redirects there).
            On the rail the wordmark hides and the box narrows to a button's width. The padding
            is the same in both states (2px, plus the header's 0.5rem), so the 28px mark stays
            put, centered over the nav icons, as the sidebar folds and unfolds. */}
        <Link
          href="/tools"
          aria-label="LendLoop home"
          className="flex items-center gap-2 rounded-md px-0.5 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring group-data-[collapsible=icon]:w-8"
        >
          <LogoMark className="h-7 shrink-0" />
          <span className="font-semibold tracking-tight group-data-[collapsible=icon]:hidden">LendLoop</span>
        </Link>
      </SidebarHeader>
      {/* group/nav: while any item is pending, the others can tell (see NavMenu). */}
      <SidebarContent className="group/nav">
        <SidebarGroup>
          <SidebarGroupLabel>{groupLabels.lending}</SidebarGroupLabel>
          <SidebarGroupContent>
            <NavMenu group="lending" />
          </SidebarGroupContent>
        </SidebarGroup>
        <RailDivider />
        <SidebarGroup>
          <SidebarGroupLabel>{groupLabels.account}</SidebarGroupLabel>
          <SidebarGroupContent>
            <NavMenu group="account" />
          </SidebarGroupContent>
        </SidebarGroup>
        <AdminNav />
      </SidebarContent>
      {/* The user, as a row like the nav items; on the rail only the avatar shows. */}
      <SidebarFooter className="pb-0">
        <SidebarUser />
      </SidebarFooter>
    </Sidebar>
  )
}
