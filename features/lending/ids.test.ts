import { describe, expect, it } from 'vitest'
import { isConvexIdShape } from './ids'

describe('isConvexIdShape', () => {
  it('accepts Convex document ids', () => {
    expect(isConvexIdShape('jd7f3c2kx0b9q8w1m6v5n4p3r2s1t0aa')).toBe(true)
    expect(isConvexIdShape('k57a9wzq3h2rjd1x6c8yb0e4n5m7t2f')).toBe(true)
  })

  it('rejects anything else', () => {
    expect(isConvexIdShape('')).toBe(false)
    expect(isConvexIdShape('abc')).toBe(false)
    expect(isConvexIdShape('not-a-real-id-but-quite-long-1234')).toBe(false)
    expect(isConvexIdShape('JD7F3C2KX0B9Q8W1M6V5N4P3R2S1T0AA')).toBe(false)
    // i, l, o and u are not in the Convex id alphabet
    expect(isConvexIdShape('jd7f3c2kx0b9q8w1m6v5n4p3r2s1t0io')).toBe(false)
    expect(isConvexIdShape('j'.repeat(60))).toBe(false)
  })
})
