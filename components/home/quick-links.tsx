import { Bookmark01Icon, HelpCircleIcon, PackageAddIcon, TaskDaily01Icon } from '@hugeicons/core-free-icons'
import Link from 'next/link'
import { Icon, type IconData } from '@/components/common/Icon'
import HowItWorks from './how-it-works'

const links: { href: string; label: string; icon: IconData }[] = [
  { href: '/listings/new', label: 'Lend a tool', icon: PackageAddIcon },
  { href: '/requests', label: 'My requests', icon: TaskDaily01Icon },
  { href: '/bookmarks', label: 'My bookmarks', icon: Bookmark01Icon },
]

const chip =
  'inline-flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm font-medium transition-colors outline-none hover:bg-foreground/8 focus-visible:ring-3 focus-visible:ring-ring/50'

/**
 * Shortcuts above the public feed: "How it works" opens a dialog; the lending pages ask
 * signed-out visitors to sign in.
 */
const QuickLinks = () => {
  return (
    <nav aria-label="Shortcuts" className="flex flex-wrap gap-2">
      <HowItWorks>
        <button type="button" className={chip}>
          <Icon icon={HelpCircleIcon} className="size-4 text-muted-foreground" />
          How it works
        </button>
      </HowItWorks>
      {links.map(({ href, label, icon }) => (
        <Link key={href} href={href} className={chip}>
          <Icon icon={icon} className="size-4 text-muted-foreground" />
          {label}
        </Link>
      ))}
    </nav>
  )
}

export default QuickLinks
