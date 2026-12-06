import Container from "@/components/common/container"
import { Logo } from "@/components/common/Logo"
import { HeaderBar } from "./HeaderBar"
import { NavAuth } from "./NavAuth"

export default function Header() {
  return (
    // See-through over the hero's glyph pattern at the top of the page; solid once scrolled.
    <HeaderBar>
      {/* Same Container as the page, so the logo and buttons line up with the content. */}
      <Container className="flex h-14 items-center gap-3 sm:px-8">
        <Logo tone="inverted" />
        <div className="flex-1" />
        {/* Sign in and "Lend a tool", or "Go to the board" and the avatar when signed in. */}
        <NavAuth />
      </Container>
    </HeaderBar>
  )
}
