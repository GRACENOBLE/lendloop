import { test, expect, type Page } from '@playwright/test'

// Signed-out visitors can see the public feed, but every lending page sits behind sign-in.
// clerkMiddleware's auth.protect() sends them to /login?redirect_url=<the page they asked
// for>, and the sign-in page (features/auth) sends them back to that redirect_url (made
// safe by safeRedirect, /tools without one), so signing in lands them on that exact page. Completing sign-in needs @clerk/testing
// and a test user, so these tests stop at the redirect.

// Shaped like a Convex id; it doesn't need to exist for the redirect.
const TOOL_PATH = '/tools/jd7f3c2kx0b9q8w1m6v5n4p3r2s1t0aa'

async function expectSignInReturningTo(page: Page, pathAndQuery: string) {
  await expect(page).toHaveURL(/\/login/)
  const redirectUrl = new URL(page.url()).searchParams.get('redirect_url')
  expect(redirectUrl, 'sign-in URL should carry redirect_url').toBeTruthy()
  const back = new URL(redirectUrl as string, page.url())
  expect(back.pathname + back.search).toBe(pathAndQuery)
}

test.describe('lending pages require sign-in', () => {
  test('a tool page redirects to /login with a redirect_url back to it', async ({ page }) => {
    await page.goto(TOOL_PATH)
    await expectSignInReturningTo(page, TOOL_PATH)
  })

  test('the board keeps its category filter through sign-in', async ({ page }) => {
    await page.goto('/tools?category=garden')
    await expectSignInReturningTo(page, '/tools?category=garden')
  })

  for (const path of ['/listings', '/listings/new', '/requests', '/incoming', '/bookmarks', '/admin/loans']) {
    test(`${path} redirects to /login`, async ({ page }) => {
      await page.goto(path)
      await expectSignInReturningTo(page, path)
    })
  }
})

test.describe('public home page', () => {
  test('shows the tagline, search and a header sign-in link to signed-out visitors', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText("Borrow what you need. Lend what you don't.")
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
    await expect(page.getByRole('searchbox', { name: /search tools/i })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Available now' })).toBeVisible()
  })

  test("bookmarking while signed out asks for sign-in, then returns to the tool's page to bookmark it", async ({
    page,
  }) => {
    await page.goto('/')
    const firstCard = page.locator('a[href^="/tools/"]').first()
    // The feed comes from the Convex deployment; with no tools listed there is nothing to bookmark.
    const hasTools = await firstCard
      .waitFor({ timeout: 15_000 })
      .then(() => true)
      .catch(() => false)
    test.skip(!hasTools, 'no tools in the feed')

    const toolPath = await firstCard.getAttribute('href')
    const toolName = (await firstCard.innerText()).split('\n')[0].trim()
    await page.getByRole('button', { name: `Bookmark ${toolName}` }).click()

    await expectSignInReturningTo(page, `${toolPath}?bookmark=1`)
  })
})
