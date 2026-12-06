import { test, expect } from '@playwright/test'

// Sign-in and sign-up are LendLoop's own forms on Clerk's hooks (features/auth). These
// tests check the routing around them and that the forms render without Clerk's
// branding. Full sign-in flows need @clerk/testing and a Clerk test user.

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
  test('login page renders the LendLoop sign-in form with a link to sign up', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByRole('heading', { level: 1, name: /sign in/i })).toBeVisible()
    await expect(page.getByLabel(/email address/i)).toBeVisible()
    await expect(page.getByLabel(/^password$/i)).toBeVisible()
    await expect(page.getByRole('button', { name: /continue with google/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /sign up/i })).toHaveAttribute('href', '/register')
    await expect(page.getByText(/secured by clerk/i)).toHaveCount(0)
  })

  test('register page renders the LendLoop sign-up form with a link to sign in', async ({ page }) => {
    await page.goto('/register')
    await expect(page.getByRole('heading', { level: 1, name: /create your account/i })).toBeVisible()
    await expect(page.getByLabel(/email address/i)).toBeVisible()
    await expect(page.getByText('At least 15 characters')).toBeVisible()
    await expect(page.getByRole('link', { name: /sign in/i })).toHaveAttribute('href', '/login')
    await expect(page.getByText(/secured by clerk/i)).toHaveCount(0)
  })

  test('the links between them keep the redirect_url', async ({ page }) => {
    await page.goto('/login?redirect_url=%2Flistings%2Fnew')
    await expect(page.getByRole('link', { name: /sign up/i })).toHaveAttribute(
      'href',
      '/register?redirect_url=%2Flistings%2Fnew',
    )
  })

  test('forgot password is a step on the sign-in page', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('button', { name: /forgot password/i }).click()
    await expect(page.getByRole('heading', { level: 1, name: /reset your password/i })).toBeVisible()
    await expect(page.getByLabel(/email address/i)).toBeVisible()
  })
})
