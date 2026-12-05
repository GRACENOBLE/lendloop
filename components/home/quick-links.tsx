import { CircleHelp, ClipboardList, PackagePlus, type LucideIcon } from 'lucide-react'
import Link from 'next/link'

const links: { href: string; label: string; icon: LucideIcon }[] = [
  { href: '#how-it-works', label: 'How it works', icon: CircleHelp },
  { href: '/listings/new', label: 'Lend a tool', icon: PackagePlus },
  { href: '/requests', label: 'My requests', icon: ClipboardList },
]

/** Shortcuts above the public feed. The lending pages ask signed-out visitors to sign in. */
const QuickLinks = () => {
  return (
    <nav aria-label="Shortcuts" className="flex flex-wrap gap-2">
      {links.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          className="inline-flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm font-medium transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Icon aria-hidden className="size-4 text-muted-foreground" />
          {label}
        </Link>
      ))}
    </nav>
  )
}

export default QuickLinks
