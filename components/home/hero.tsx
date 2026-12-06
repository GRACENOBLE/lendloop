import { Suspense } from 'react'
import Container from '@/components/common/container'
import GlyphField from '@/components/common/GlyphField'
import { ToolSearch } from '@/features/lending/components/ToolSearch'

const Hero = () => {
  return (
    // -mt-14 pulls the band up under the sticky header (h-14), which is see-through at the
    // top of the page, so the glyph pattern runs behind the logo and buttons too.
    <section className="relative isolate -mt-14 overflow-hidden rounded-b-[2rem] bg-primary text-primary-foreground">
      {/* A changing pattern of blaze orange glyphs behind the content, with a patch that follows
          the mouse. */}
      <div data-slot="hero-background" aria-hidden="true" className="absolute inset-0">
        <GlyphField color="#ff6700" />
      </div>
      {/* The band starts at the top of the page, under the header, so the top padding
          includes the header's height (h-14, 3.5rem) and matches the bottom padding: the
          content is centered in the whole dark block, below the header. */}
      <Container className="relative flex flex-col items-center pt-24 pb-24 text-center sm:px-8 sm:pt-30 sm:pb-30 lg:pt-34 lg:pb-34">
        <h1 className="max-w-3xl text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl">
          Borrow what you need. Lend what you don&apos;t.
        </h1>
        {/* ToolSearch reads ?q= from the URL, which needs a Suspense boundary. */}
        <Suspense fallback={<div className="mt-10 h-[3.25rem] w-full max-w-2xl rounded-xl bg-background sm:mt-12" />}>
          <ToolSearch className="mt-10 max-w-2xl ring-0 sm:mt-12" />
        </Suspense>
      </Container>
    </section>
  )
}

export default Hero
