import { Show, SignInButton } from '@clerk/nextjs'
import Link from 'next/link'
import { Suspense } from 'react'
import Container from '@/components/common/container'
import { Button } from '@/components/ui/button'
import { ToolSearch } from '@/features/lending/components/ToolSearch'

const Hero = () => {
  return (
    <section className="rounded-b-[2rem] bg-primary text-primary-foreground">
      <Container className="flex flex-col items-center py-12 text-center sm:px-8 sm:py-16">
        <h1 className="max-w-3xl text-3xl font-semibold tracking-tight text-balance sm:text-5xl">
          Borrow what you need. Lend what you don&apos;t.
        </h1>
        <p className="mt-4 max-w-xl text-pretty text-primary-foreground/70">
          A neighborhood tool-lending board: borrow the drill for a weekend, lend the ladder that
          sits in your garage.
        </p>
        {/* ToolSearch reads ?q= from the URL, which needs a Suspense boundary. */}
        <Suspense fallback={<div className="mt-8 h-[3.25rem] w-full max-w-2xl rounded-xl bg-background" />}>
          <ToolSearch className="mt-8 max-w-2xl ring-0" />
        </Suspense>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {/* <Show> reads the request when rendered on the server, so keep it inside Suspense. */}
          <Suspense>
            <Show when="signed-out">
              {/* Force the board: otherwise Clerk would return the visitor to this page. */}
              <SignInButton mode="redirect" forceRedirectUrl="/tools" signUpForceRedirectUrl="/tools">
                <Button variant="secondary">Sign in to lend or borrow</Button>
              </SignInButton>
            </Show>
            <Show when="signed-in">
              <Button asChild variant="secondary">
                <Link href="/tools">Go to the board</Link>
              </Button>
            </Show>
          </Suspense>
        </div>
      </Container>
    </section>
  )
}

export default Hero
