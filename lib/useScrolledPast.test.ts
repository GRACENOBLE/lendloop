import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useScrolledPast } from './useScrolledPast'

type Callback = (entries: Partial<IntersectionObserverEntry>[]) => void
let observers: { callback: Callback; options?: IntersectionObserverInit; targets: Element[]; disconnect: () => void }[]

beforeEach(() => {
  observers = []
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      targets: Element[] = []
      constructor(
        public callback: Callback,
        public options?: IntersectionObserverInit,
      ) {
        observers.push(this as never)
      }
      observe(target: Element) {
        this.targets.push(target)
      }
      disconnect = vi.fn()
    },
  )
  document.body.innerHTML = '<form data-slot="hero-search"></form>'
})

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

const report = (isIntersecting: boolean, top: number) =>
  act(() => observers[0].callback([{ isIntersecting, boundingClientRect: { top } as DOMRect }]))

describe('useScrolledPast', () => {
  it('watches the element, with the top of the view moved down by the header (4rem, 64px)', () => {
    renderHook(() => useScrolledPast('[data-slot="hero-search"]', 4))
    expect(observers[0].targets).toEqual([document.querySelector('[data-slot="hero-search"]')])
    expect(observers[0].options?.rootMargin).toBe('-64px 0px 0px 0px')
  })

  it('is false while the element shows, and true once it has gone up behind the header', () => {
    const { result } = renderHook(() => useScrolledPast('[data-slot="hero-search"]', 4))
    expect(result.current).toBe(false)
    report(false, -20)
    expect(result.current).toBe(true)
    report(true, 120)
    expect(result.current).toBe(false)
  })

  it('stays false for an element out of view below, not yet scrolled to', () => {
    const { result } = renderHook(() => useScrolledPast('[data-slot="hero-search"]', 4))
    report(false, 900)
    expect(result.current).toBe(false)
  })

  it('is false, watching nothing, when there is no such element; and stops watching on unmount', () => {
    document.body.innerHTML = ''
    const { result } = renderHook(() => useScrolledPast('[data-slot="hero-search"]', 4))
    expect(result.current).toBe(false)
    expect(observers).toHaveLength(0)

    document.body.innerHTML = '<form data-slot="hero-search"></form>'
    const { unmount } = renderHook(() => useScrolledPast('[data-slot="hero-search"]', 4))
    unmount()
    expect(observers[0].disconnect).toHaveBeenCalled()
  })

  it('is false, without failing, where IntersectionObserver is missing', () => {
    vi.stubGlobal('IntersectionObserver', undefined)
    const { result } = renderHook(() => useScrolledPast('[data-slot="hero-search"]', 4))
    expect(result.current).toBe(false)
  })
})
