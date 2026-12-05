import { Show, SignInButton } from '@clerk/nextjs'
import Link from 'next/link'
import { Suspense } from 'react'
import Container from '@/components/common/container'
import { Button } from '@/components/ui/button'

const Hero = () => {
  return (
    <section className="py-20 sm:py-28">
      <Container className="flex flex-col items-center text-center sm:px-8">
        <p className="rounded-full border px-3 py-1 text-xs font-medium text-muted-foreground">
          Neighbors sharing tools
        </p>
        <h1 className="mt-6 max-w-3xl text-4xl font-semibold tracking-tight text-balance sm:text-6xl">
          Borrow what you need. Lend what you don&apos;t.
        </h1>
        <p className="mt-6 max-w-xl text-lg text-pretty text-muted-foreground">
          LendLoop is a neighborhood tool-lending board: list the tools you rarely use, borrow the ones
          you need for a weekend, and give them back when you&apos;re done.
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          {/* <Show> reads the request when rendered on the server, so keep it inside Suspense. */}
          <Suspense>
            <Show when="signed-out">
              {/* Force the board: otherwise Clerk would return the visitor to this page. */}
              <SignInButton mode="redirect" forceRedirectUrl="/tools" signUpForceRedirectUrl="/tools">
                <Button size="lg">Sign in to lend or borrow</Button>
              </SignInButton>
            </Show>
            <Show when="signed-in">
              <Button asChild size="lg">
                <Link href="/tools">Go to the board</Link>
              </Button>
            </Show>
          </Suspense>
          <Button asChild size="lg" variant="ghost">
            <a href="#available">See what&apos;s available</a>
          </Button>
        </div>
      </Container>
    </section>
  )
}

export default Hero
