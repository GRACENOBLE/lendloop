'use client'

import { Logout03Icon, UserCircleIcon } from '@hugeicons/core-free-icons'
import { useClerk, useUser } from '@clerk/nextjs'
import { Icon } from '@/components/common/Icon'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar'

/** Up to two initials from the name, else the email's first letter, else "?". */
export function initialsOf(name: string | null | undefined, email: string | null | undefined) {
  const words = name?.trim().split(/\s+/).filter(Boolean) ?? []
  if (words.length) return words.slice(0, 2).map((word) => word[0].toUpperCase()).join('')
  return email?.[0]?.toUpperCase() ?? '?'
}

/**
 * The signed-in user as the sidebar's last row, styled like the nav rows above it: a
 * SidebarMenuButton with the same hover chip, the avatar where their icons sit and the
 * name where their labels start. It opens a menu with the name and email, Clerk's
 * profile (Manage account) and Sign out. On the icon rail only the avatar shows.
 *
 * The avatar is 20px, a touch larger than the 16px icons, so the row trims its left
 * padding and gap by 2px each (pl-1.5, gap-1.5): the avatar's center lines up with the
 * icons' and the name with their labels. On the rail the same 6px padding frames it in
 * the 32px square.
 */
export function SidebarUser() {
  const { isLoaded, isSignedIn, user } = useUser()
  const { signOut, openUserProfile } = useClerk()

  if (!isLoaded || !isSignedIn || !user) return null

  const email = user.primaryEmailAddress?.emailAddress ?? null
  const name = user.fullName?.trim() || email || 'Account'

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton className="gap-1.5 pl-1.5 hover:bg-background/60 data-open:bg-background data-open:hover:bg-background group-data-[collapsible=icon]:p-1.5!">
              <Avatar aria-hidden="true" className="size-5">
                <AvatarImage src={user.imageUrl} alt="" />
                <AvatarFallback className="text-[0.625rem]">{initialsOf(user.fullName, email)}</AvatarFallback>
              </Avatar>
              <span>{name}</span>
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-(--radix-dropdown-menu-trigger-width) min-w-56">
            <DropdownMenuLabel className="flex flex-col gap-0.5">
              <span className="truncate text-sm font-medium text-foreground">{name}</span>
              {email && email !== name && <span className="truncate font-normal">{email}</span>}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => openUserProfile()}>
              <Icon icon={UserCircleIcon} />
              Manage account
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => signOut({ redirectUrl: '/' })}>
              <Icon icon={Logout03Icon} />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
