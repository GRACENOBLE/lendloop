import { Bookmark01Icon, DashboardSquare02Icon, GridViewIcon, InboxIcon, PackageIcon, SentIcon, Settings01Icon } from '@hugeicons/core-free-icons'
import { Icon } from '@/components/common/Icon'
import { Logo } from '@/components/common/Logo'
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
} from '@/components/ui/sidebar'
import { UserButton } from '@clerk/nextjs'
import Link from 'next/link'

export const navItems = [
  { title: 'Board', url: '/tools', icon: GridViewIcon },
  { title: 'My listings', url: '/listings', icon: PackageIcon },
  { title: 'My requests', url: '/requests', icon: SentIcon },
  { title: 'Bookmarks', url: '/bookmarks', icon: Bookmark01Icon },
  { title: 'Incoming requests', url: '/incoming', icon: InboxIcon },
  { title: 'Dashboard', url: '/dashboard', icon: DashboardSquare02Icon },
  { title: 'Settings', url: '/settings', icon: Settings01Icon },
]

export function AppSidebar() {
  return (
    <Sidebar>
      <SidebarHeader className="px-4 py-3">
        <Logo />
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Menu</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild>
                    <Link href={item.url}>
                      <Icon icon={item.icon} />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="p-3">
        <UserButton showName />
      </SidebarFooter>
    </Sidebar>
  )
}
