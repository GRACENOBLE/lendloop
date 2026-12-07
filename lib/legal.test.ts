import { describe, expect, it } from 'vitest'
import { LEGAL } from './legal'

describe('LEGAL', () => {
  it('names the operator, their country and how to reach them, in one place for both documents', () => {
    expect(LEGAL.operator).toBe('Asiimwe Grace Noble')
    expect(LEGAL.country).toBe('Uganda')
    expect(LEGAL.contactEmail).toBe('asiimwegracenoble@gmail.com')
    expect(LEGAL.siteUrl).toBe('https://lendloop.asiimwenoble.com')
  })

  it('dates the current versions, shown on both pages', () => {
    expect(LEGAL.lastUpdated).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(LEGAL.lastUpdatedLabel).toBe('8 December 2026')
  })
})
