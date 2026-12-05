import Link from "next/link"
import Container from "@/components/common/container"
import { Logo } from "@/components/common/Logo"
import { Button } from "@/components/ui/button"
import { NavAuth } from "./NavAuth"

export default function Header() {
  return (
    // Same color as the hero band below it, so the two read as one block.
    <header className="sticky top-0 z-50 w-full bg-primary text-primary-foreground">
      {/* Same Container as the page, so the logo and buttons line up with the content. */}
      <Container className="flex h-14 items-center gap-3 sm:px-8">
        <Logo tone="inverted" />
        <div className="flex-1" />
        <NavAuth />
        {/* Signed-out visitors are asked to sign in first, then land on the form. */}
        <Button asChild size="sm" variant="secondary">
          <Link href="/listings/new">Lend a tool</Link>
        </Button>
      </Container>
    </header>
  )
}
