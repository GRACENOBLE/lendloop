import {
  AxeIcon,
  DrillIcon,
  HammerIcon,
  PaintRollerIcon,
  ShovelIcon,
  TapeMeasureIcon,
  WrenchIcon,
} from '@hugeicons/core-free-icons'
import { Suspense } from 'react'
import Container from '@/components/common/container'
import GlyphField from '@/components/common/GlyphField'
import { ToolSearchCombobox } from '@/features/lending/components/ToolSearchCombobox'

/** What the hero's field is made of: tools, the things neighbours lend each other. */
const HERO_TOOLS = [DrillIcon, HammerIcon, WrenchIcon, AxeIcon, ShovelIcon, PaintRollerIcon, TapeMeasureIcon]

const Hero = () => {
  return (
    // A muted panel inset 0.5rem from the page's sides and top, like a screen inside the
    // screen. -mt-14 pulls it up under the sticky header (pt-2 + h-14) to 0.5rem from the top,
    // level with the header's own panel, which is see-through there: the logo, buttons and
    // glyphs share the hero.
    <section className="relative isolate mx-2 -mt-14 overflow-hidden rounded-[2rem] bg-muted text-foreground">
      {/* A changing pattern of blaze orange tools behind the content, with a patch that follows
          the mouse. At half strength, so it stays a background: the brightest are under 50%. */}
      <div data-slot="hero-background" aria-hidden="true" className="absolute inset-0 opacity-50">
        <GlyphField color="#ff6700" tools={HERO_TOOLS} cellRem={1.25} />
      </div>
      {/* The panel starts under the header, so the top padding includes the header's height
          (h-14, 3.5rem) and matches the bottom padding: the content is centered in the panel
          below the header. */}
      <Container className="relative flex flex-col items-center pt-24 pb-24 text-center sm:px-8 sm:pt-30 sm:pb-30 lg:pt-34 lg:pb-34">
        <h1 className="max-w-3xl text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl">
          Borrow what you need. Lend what you don&apos;t.
        </h1>
        {/* The dashboard's search, as the big box: it suggests available tools as you type,
            each opening its page after sign-in, and Search filters the feed below (?q=). It
            reads the URL, which needs a Suspense boundary. */}
        {/* data-slot="hero-search": the home header shows its own search once this one has
            scrolled up behind it (HeaderSearch). */}
        <div data-slot="hero-search" className="mt-10 w-full max-w-2xl sm:mt-12">
          <Suspense fallback={<div className="h-13 w-full rounded-xl bg-background" />}>
            <ToolSearchCombobox size="lg" placeholder="What do you need to borrow?" />
          </Suspense>
        </div>
      </Container>
    </section>
  )
}

export default Hero
