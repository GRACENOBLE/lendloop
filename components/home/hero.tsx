import { Show } from '@clerk/nextjs'
import Link from 'next/link'
import { Suspense } from 'react'
import Container from '@/components/common/container'
import Grainient from '@/components/common/Grainient'
import { Button } from '@/components/ui/button'
import { ToolSearch } from '@/features/lending/components/ToolSearch'

const Hero = () => {
  return (
    <section className="relative isolate overflow-hidden rounded-b-[2rem] bg-primary text-primary-foreground">
      {/* An animated, grainy gradient behind the content. It starts from the header's color
          at the top edge, so the header and the hero still read as one block. */}
      <div data-slot="hero-background" aria-hidden="true" className="absolute inset-0">
        <Grainient
          colors={['#171717', '#1e1b4b', '#3730a3', '#6366f1', '#a5b4fc']}
          angle={180}
          clickSwirl={false}
        />
      </div>
      {/* The header above is the same color, so the dark block starts at the top of the
          page. To center the content in that whole block, the bottom padding is the top
          padding plus the header's height (h-14, 3.5rem). */}
      <Container className="relative flex flex-col items-center pt-10 pb-24 text-center sm:px-8 sm:pt-16 sm:pb-30 lg:pt-20 lg:pb-34">
        <h1 className="max-w-3xl text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl">
          Borrow what you need. Lend what you don&apos;t.
        </h1>
        {/* ToolSearch reads ?q= from the URL, which needs a Suspense boundary. */}
        <Suspense fallback={<div className="mt-10 h-[3.25rem] w-full max-w-2xl rounded-xl bg-background sm:mt-12" />}>
          <ToolSearch className="mt-10 max-w-2xl ring-0 sm:mt-12" />
        </Suspense>
        {/* Signed-out visitors sign in from the header. <Show> reads the request when
            rendered on the server, so keep it inside Suspense. */}
        <Suspense>
          <Show when="signed-in">
            <Button asChild variant="secondary" className="mt-6">
              <Link href="/tools">Go to the board</Link>
            </Button>
          </Show>
        </Suspense>
      </Container>
    </section>
  )
}

export default Hero
