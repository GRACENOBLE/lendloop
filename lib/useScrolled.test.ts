import { afterEach, describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useScrolled } from './useScrolled'

function scrollTo(y: number) {
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true })
  window.dispatchEvent(new Event('scroll'))
}

afterEach(() => scrollTo(0))

describe('useScrolled', () => {
  it('is false at the top of the page', () => {
    const { result } = renderHook(() => useScrolled())
    expect(result.current).toBe(false)
  })

  it('turns true once the page scrolls, and false again back at the top', () => {
    const { result } = renderHook(() => useScrolled())
    act(() => scrollTo(120))
    expect(result.current).toBe(true)
    act(() => scrollTo(0))
    expect(result.current).toBe(false)
  })

  it('stays false until the page scrolls past the threshold', () => {
    const { result } = renderHook(() => useScrolled(40))
    act(() => scrollTo(40))
    expect(result.current).toBe(false)
    act(() => scrollTo(41))
    expect(result.current).toBe(true)
  })

  it('is true on mount when the page is already scrolled (e.g. after a reload)', () => {
    scrollTo(300)
    const { result } = renderHook(() => useScrolled())
    expect(result.current).toBe(true)
  })
})
