'use client'

import { Button } from '@/components/ui/button'

/**
 * "Try again" on the error pages: reloads the whole page, a fresh request to the server.
 * An error boundary's own reset (or retry) only re-renders what failed, which rarely gets
 * past an error from the server render. `reload` is for tests: jsdom can't reload.
 */
export function ReloadButton({ reload = () => window.location.reload() }: { reload?: () => void }) {
  return <Button onClick={() => reload()}>Try again</Button>
}
