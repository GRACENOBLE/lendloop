'use client'

import { Logout03Icon, UserCircleIcon } from '@hugeicons/core-free-icons'
import { useClerk, useUser } from '@clerk/nextjs'
import posthog from 'posthog-js'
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
 * SidebarMenuButton with the same hover chip, the avatar first and then the name. It
 * opens a menu with the name and email, Clerk's
 * profile (Manage account) and Sign out. On the icon rail only the avatar shows.
 *
 * The avatar is the row's full height (32px), with no padding around it: flush with the
 * row's left edge, the name 8px after it. On the rail it fills the 32px square.
 */
export function SidebarUser() {
  const { isLoaded, isSignedIn, user } = useUser()
  const { signOut, openUserProfile } = useClerk()

  if (!isLoaded || !isSignedIn || !user) return null

  const email = user.primaryEmailAddress?.emailAddress ?? null
  const name = user.fullName?.trim() || email || 'Account'

  function handleSignOut() {
    posthog.reset()
    void signOut({ redirectUrl: '/' })
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton className="p-0 pr-2 hover:bg-background/60 data-open:bg-background data-open:hover:bg-background group-data-[collapsible=icon]:p-0!">
              <Avatar aria-hidden="true" className="size-8">
                <AvatarImage src={user.imageUrl} alt="" />
                <AvatarFallback className="text-xs">{initialsOf(user.fullName, email)}</AvatarFallback>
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
            <DropdownMenuItem onSelect={handleSignOut}>
              <Icon icon={Logout03Icon} />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
