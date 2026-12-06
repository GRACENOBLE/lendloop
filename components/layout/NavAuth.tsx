import Link from 'next/link'
import { Suspense } from 'react'
import { Show, UserButton } from '@clerk/nextjs'
import { Button } from '@/components/ui/button'

/**
 * The home header's right side. Signed out: "Sign in", then "Lend a tool" (which asks
 * them to sign in first, then lands on the form). Signed in: "Go to the board", then
 * the user's avatar menu.
 */
export function NavAuth() {
  // <Show> reads the request when rendered on the server, so keep it inside Suspense.
  return (
    <Suspense>
      <Show when="signed-out">
        <Button asChild variant="ghost" size="sm">
          <Link href="/login">Sign in</Link>
        </Button>
        <Button asChild size="sm" variant="secondary">
          <Link href="/listings/new">Lend a tool</Link>
        </Button>
      </Show>
      <Show when="signed-in">
        <Button asChild size="sm" variant="secondary">
          <Link href="/tools">Go to the board</Link>
        </Button>
        <UserButton />
      </Show>
    </Suspense>
  )
}
