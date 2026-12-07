"use client"

import * as Sentry from "@sentry/nextjs"
import posthog from "posthog-js"
import { useEffect } from "react"
import { ReloadButton } from "@/components/common/ReloadButton"

interface GlobalErrorProps {
  error: Error & { digest?: string }
  /** Unused: Try again reloads the page instead (ReloadButton). */
  reset: () => void
}

export default function GlobalError({ error }: GlobalErrorProps) {
  useEffect(() => {
    Sentry.captureException(error)
    posthog.captureException(error)
  }, [error])

  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-background text-foreground font-sans">
        <div className="min-h-screen flex flex-col items-center justify-center gap-6 px-4 text-center">
          <div className="space-y-2">
            <h1 className="text-3xl font-bold text-foreground">
              Something went wrong
            </h1>
            <p className="text-muted-foreground">
              {error.message ||
                "A critical error occurred. Please reload the page."}
            </p>
            {error.digest && (
              <p className="text-xs text-muted-foreground font-mono">
                Reference: {error.digest}
              </p>
            )}
          </div>
          <ReloadButton />
        </div>
      </body>
    </html>
  )
}
