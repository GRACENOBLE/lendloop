import Link from 'next/link'
import Container from '@/components/common/container'
import { LEGAL } from '@/lib/legal'

const LINK = 'rounded-sm transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50'

/** A muted strip under the public pages: the copyright, then the privacy policy, terms and contact. */
const Footer = () => {
  return (
    // A muted strip inset from the page edges, like the hero at the top: no rule or outline.
    <footer className="mx-2 mb-2 rounded-2xl bg-muted">
      <Container className="flex flex-col gap-3 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <p>© {new Date().getFullYear()} LendLoop</p>
        <nav aria-label="Legal" className="flex flex-wrap gap-x-5 gap-y-2">
          <Link href="/privacy" className={LINK}>
            Privacy
          </Link>
          <Link href="/terms" className={LINK}>
            Terms
          </Link>
          <a href={`mailto:${LEGAL.contactEmail}`} className={LINK}>
            Contact
          </a>
        </nav>
      </Container>
    </footer>
  )
}

export default Footer
