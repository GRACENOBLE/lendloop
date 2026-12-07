import Link from 'next/link'
import type { ReactNode } from 'react'
import GlyphField from '@/components/common/GlyphField'
import { TOOL_CELL_REM, TOOL_GLYPHS } from '@/components/common/toolGlyphs'
import { Logo } from '@/components/common/Logo'

/**
 * The sign-in, sign-up and SSO callback pages: a brand panel (from `lg` up) beside the
 * form, centred in the rest of the screen. Each page brings its own `h1`.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-svh flex-1 lg:grid-cols-2">
      <aside className="relative isolate hidden overflow-hidden bg-primary text-primary-foreground lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        {/* The hero's drifting blaze orange tools, at half strength like the hero's, on the dark surface. */}
        <div data-slot="auth-background" aria-hidden="true" className="absolute inset-0 opacity-50">
          <GlyphField color="#ff6700" tools={TOOL_GLYPHS} cellRem={TOOL_CELL_REM} />
        </div>
        {/* Fades the glyphs out behind the tagline so it stays readable. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-t from-primary via-primary/80 to-transparent" />
        <Logo tone="inverted" className="relative self-start" />
        <figure className="relative max-w-md space-y-4">
          <blockquote>
            <p className="text-4xl leading-tight font-semibold tracking-tight text-balance">
              Borrow what you need. Lend what you don&apos;t.
            </p>
          </blockquote>
          <figcaption className="text-base text-pretty text-primary-foreground/70">
            Your neighbors already own the ladder, the drill and the hedge trimmer. LendLoop helps you borrow
            them, and lend yours.
          </figcaption>
        </figure>
      </aside>

      <main className="flex flex-col items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-sm">
          <Logo className="mb-10 lg:hidden" />
          {children}
          {/* Signing up or in is agreeing to the terms, so say so where it happens. */}
          <p className="mt-8 text-center text-xs text-pretty text-muted-foreground">
            By continuing, you agree to our{' '}
            <Link href="/terms" className="underline underline-offset-4 hover:text-foreground">
              Terms of use
            </Link>{' '}
            and{' '}
            <Link href="/privacy" className="underline underline-offset-4 hover:text-foreground">
              Privacy policy
            </Link>
            .
          </p>
        </div>
      </main>
    </div>
  )
}
