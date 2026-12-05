import { test, expect } from '@playwright/test'

// Past 1280px the root font size grows at half the viewport's rate, capped at 1.3x
// (see --viewport-scale in app/globals.css), so everything sized in rem scales with it.
const cases = [
  { width: 390, fontSize: 16 },
  { width: 1280, fontSize: 16 },
  { width: 1600, fontSize: 18 }, // 1.125x
  { width: 1920, fontSize: 20 }, // 1.25x
  { width: 2560, fontSize: 20.8 }, // capped at 1.3x
]

for (const { width, fontSize } of cases) {
  test(`root font size is ${fontSize}px at ${width}px wide, with no horizontal scroll`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    const { rootFontSize, scrollWidth, clientWidth } = await page.evaluate(() => ({
      rootFontSize: parseFloat(getComputedStyle(document.documentElement).fontSize),
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }))
    expect(rootFontSize).toBeCloseTo(fontSize, 1)
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth)
  })
}
