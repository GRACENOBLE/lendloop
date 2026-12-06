import { describe, expect, it } from 'vitest'
import { MAX_PHOTO_BYTES, photoProblem } from './photo'

const file = (type: string, size = 1000) => {
  const f = new File(['x'], 'photo', { type })
  Object.defineProperty(f, 'size', { value: size })
  return f
}

describe('photoProblem', () => {
  it('accepts images up to 5 MB', () => {
    expect(MAX_PHOTO_BYTES).toBe(5 * 1024 * 1024)
    expect(photoProblem(file('image/jpeg'))).toBeNull()
    expect(photoProblem(file('image/png', MAX_PHOTO_BYTES))).toBeNull()
  })

  it('rejects files that are not images', () => {
    expect(photoProblem(file('application/pdf'))).toMatch(/image file/i)
    expect(photoProblem(file(''))).toMatch(/image file/i)
  })

  it('rejects images over 5 MB', () => {
    expect(photoProblem(file('image/jpeg', MAX_PHOTO_BYTES + 1))).toMatch(/5 MB or smaller/)
  })
})
