"use client"

import * as Sentry from "@sentry/nextjs"
import { useEffect } from "react"
import { ReloadButton } from "@/components/common/ReloadButton"

interface ErrorPageProps {
  error: Error & { digest?: string }
  /** Unused: Try again reloads the page instead (ReloadButton). */
  reset: () => void
}

export default function ErrorPage({ error }: ErrorPageProps) {
  useEffect(() => {
    Sentry.captureException(error)
  }, [error])

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-6 px-4 text-center">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold text-foreground">
          Something went wrong
        </h1>
        <p className="text-muted-foreground">
          {error.message || "An unexpected error occurred. Please try again."}
        </p>
        {error.digest && (
          <p
            data-testid="error-digest"
            className="text-xs text-muted-foreground font-mono"
          >
            Reference: {error.digest}
          </p>
        )}
      </div>
      <ReloadButton />
    </div>
  )
}
