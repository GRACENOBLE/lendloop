import { Logo } from "@/components/common/Logo"
import { HeaderBar } from "./HeaderBar"
import { NavAuth } from "./NavAuth"

export default function Header() {
  return (
    // A rounded panel as wide as the page's content, see-through over the hero at the top of
    // the page and filled once it scrolls (HeaderBar).
    <HeaderBar>
      <Logo />
      <div className="flex-1" />
      {/* Sign in and "Lend a tool", or "Go to the board" and the avatar when signed in. */}
      <NavAuth />
    </HeaderBar>
  )
}
