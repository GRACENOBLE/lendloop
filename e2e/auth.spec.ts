import { test, expect } from '@playwright/test'

// Sign-in UI is Clerk's <SignIn /> / <SignUp />. These tests check our routing around
// it, not Clerk's form. Full sign-in flows need @clerk/testing and a Clerk test user.

test.describe('auth guard', () => {
  test('redirects /dashboard to /login when signed out', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/login/)
  })

  test('redirects /settings to /login when signed out', async ({ page }) => {
    await page.goto('/settings')
    await expect(page).toHaveURL(/\/login/)
  })
})

test.describe('auth pages', () => {
  test('login page renders the Clerk sign-in form with a link to sign up', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByLabel(/email address/i)).toBeVisible()
    await expect(page.getByRole('link', { name: /sign up/i })).toBeVisible()
  })

  test('register page renders the Clerk sign-up form with a link to sign in', async ({ page }) => {
    await page.goto('/register')
    await expect(page.getByLabel(/email address/i)).toBeVisible()
    await expect(page.getByRole('link', { name: /sign in/i })).toBeVisible()
  })
})
