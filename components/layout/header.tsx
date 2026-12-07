import { Logo } from "@/components/common/Logo"
import { HeaderBar } from "./HeaderBar"
import { HeaderSearch } from "./HeaderSearch"
import { NavAuth } from "./NavAuth"

export default function Header() {
  return (
    // A rounded panel as wide as the page's content, see-through over the hero at the top of
    // the page and filled once it scrolls (HeaderBar).
    <HeaderBar>
      {/* Three columns from md, so the search sits in the true middle whatever the widths of
          the logo and the buttons; on phones the search is hidden and they take the ends. */}
      <div className="grid flex-1 grid-cols-[1fr_auto] items-center gap-3 md:grid-cols-[1fr_minmax(0,32rem)_1fr]">
        <Logo className="justify-self-start" />
        {/* The search, once the hero's has scrolled away. */}
        <HeaderSearch />
        {/* Sign in and "Lend a tool", or "Go to the board" and the avatar when signed in. */}
        <div className="justify-self-end">
          <NavAuth />
        </div>
      </div>
    </HeaderBar>
  )
}
