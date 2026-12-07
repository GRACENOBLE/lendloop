import type { ReactNode } from 'react'
import Container from '@/components/common/container'
import Footer from '@/components/layout/footer'
import Header from '@/components/layout/header'
import { LEGAL } from '@/lib/legal'

export interface LegalSection {
  /** The anchor, so a section can be linked to: /privacy#your-rights. */
  id: string
  title: string
  body: ReactNode
}

/**
 * The privacy policy and terms of use: the home header, the title and the date of this
 * version, a contents list linking to each numbered section, then the sections, and the footer.
 * Long-form text styles come from the article's child selectors (there is no typography plugin).
 */
export function LegalPage({ title, intro, sections }: { title: string; intro: ReactNode; sections: LegalSection[] }) {
  return (
    <div className="flex flex-1 flex-col">
      <Header />
      <main className="flex-1">
        <Container className="py-10 sm:px-8 sm:py-14">
          <article className="mx-auto max-w-3xl">
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
            <p className="mt-2 text-sm text-muted-foreground">Last updated {LEGAL.lastUpdatedLabel}</p>
            <div className="mt-6 text-base leading-relaxed">{intro}</div>

            <nav aria-label="Contents" className="mt-8 rounded-2xl bg-muted p-5 sm:p-6">
              <p className="text-sm font-medium">Contents</p>
              <ol className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
                {sections.map((section, index) => (
                  <li key={section.id}>
                    <a
                      href={`#${section.id}`}
                      className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                    >
                      {index + 1}. {section.title}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>

            <div className="mt-10 space-y-10 text-[0.9375rem] leading-relaxed text-foreground/90 [&_a]:font-medium [&_a]:text-foreground [&_a]:underline [&_a]:underline-offset-4 [&_p+p]:mt-3 [&_p+ul]:mt-3 [&_strong]:font-medium [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5 [&_ul+p]:mt-3">
              {sections.map((section, index) => (
                <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`} className="scroll-mt-24">
                  <h2 id={`${section.id}-title`} className="mb-3 text-xl font-semibold tracking-tight text-foreground">
                    {index + 1}. {section.title}
                  </h2>
                  {section.body}
                </section>
              ))}
            </div>
          </article>
        </Container>
      </main>
      <Footer />
    </div>
  )
}

/** The contact address as a mail link. */
export function ContactEmail() {
  return <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a>
}
