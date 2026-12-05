'use client'

import { SecurityCheckIcon } from '@hugeicons/core-free-icons'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/features/lending/components/EmptyState'
import { RequestListSkeleton } from '@/features/lending/components/RequestList'
import { useRole } from '../hooks/useRole'

/**
 * Renders its children for admins only, so their admin-only queries are never called
 * for anyone else. A convenience for the UI: the functions refuse non-admins themselves.
 */
export function AdminOnly({ children }: { children: ReactNode }) {
  const role = useRole()
  if (role === undefined) return <RequestListSkeleton />
  if (role !== 'admin') {
    return (
      <EmptyState
        icon={SecurityCheckIcon}
        title="This page is for admins."
        description="Ask an admin if you think you should have access."
        className="my-auto"
        action={
          <Button asChild>
            <Link href="/tools">Back to the board</Link>
          </Button>
        }
      />
    )
  }
  return children
}
