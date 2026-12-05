import Link from 'next/link'
import { Suspense } from 'react'
import { Show, UserButton } from '@clerk/nextjs'
import { Button } from '@/components/ui/button'

export function NavAuth() {
  // <Show> reads the request when rendered on the server, so keep it inside Suspense.
  return (
    <Suspense>
      <Show when="signed-out">
        <Button asChild variant="ghost" size="sm">
          <Link href="/login">Sign in</Link>
        </Button>
      </Show>
      <Show when="signed-in">
        <UserButton />
      </Show>
    </Suspense>
  )
}
