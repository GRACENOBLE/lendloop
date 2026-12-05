import { Inbox, LayoutDashboard, LayoutGrid, Package, Send, Settings } from 'lucide-react'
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
  { title: 'Board', url: '/tools', icon: LayoutGrid },
  { title: 'My listings', url: '/listings', icon: Package },
  { title: 'My requests', url: '/requests', icon: Send },
  { title: 'Incoming requests', url: '/incoming', icon: Inbox },
  { title: 'Dashboard', url: '/dashboard', icon: LayoutDashboard },
  { title: 'Settings', url: '/settings', icon: Settings },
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
                      <item.icon />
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
