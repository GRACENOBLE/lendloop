import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'

const isProtectedRoute = createRouteMatcher([
  '/dashboard(.*)',
  '/settings(.*)',
  '/tools(.*)',
  '/listings(.*)',
  '/requests(.*)',
  '/incoming(.*)',
  '/bookmarks(.*)',
  '/admin(.*)',
])

const isHome = createRouteMatcher(['/'])

// Signed-in visitors to the home page go to the board instead, keeping ?q= and
// ?category= (the board reads the same ones). Signed-out visitors to protected pages
// are redirected to the sign-in page (/login) with `?redirect_url=<the page they asked
// for>`, so sign-in returns them there.
export default clerkMiddleware(
  async (auth, req) => {
    if (isHome(req)) {
      const { userId } = await auth()
      if (userId) {
        const board = new URL('/tools', req.url)
        board.search = req.nextUrl.search
        return NextResponse.redirect(board)
      }
    }
    if (isProtectedRoute(req)) await auth.protect()
  },
  { signInUrl: '/login', signUpUrl: '/register' },
)

export const config = {
  matcher: [
    // Skip Next.js internals and static files
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    // Always run for API routes
    '/(api|trpc)(.*)',
  ],
}
