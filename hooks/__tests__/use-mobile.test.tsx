import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { useIsMobile } from '../use-mobile'

const listeners = new Set<() => void>()

function setWidth(width: number) {
  vi.stubGlobal('innerWidth', width)
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: width < 768,
    media: query,
    addEventListener: (_: string, cb: () => void) => listeners.add(cb),
    removeEventListener: (_: string, cb: () => void) => listeners.delete(cb),
  }))
}

afterEach(() => {
  listeners.clear()
  vi.unstubAllGlobals()
})

function Probe() {
  return <span>{useIsMobile() ? 'mobile' : 'desktop'}</span>
}

describe('useIsMobile', () => {
  it('reports desktop when rendered on the server, so hydration matches whatever the width', () => {
    setWidth(390)
    expect(renderToString(<Probe />)).toContain('desktop')
  })

  it('reads the width in the browser', () => {
    setWidth(390)
    expect(renderHook(() => useIsMobile()).result.current).toBe(true)
    setWidth(1440)
    expect(renderHook(() => useIsMobile()).result.current).toBe(false)
  })

  it('follows the breakpoint as the window resizes', () => {
    setWidth(1440)
    const { result } = renderHook(() => useIsMobile())
    expect(result.current).toBe(false)
    act(() => {
      vi.stubGlobal('innerWidth', 390)
      for (const cb of listeners) cb()
    })
    expect(result.current).toBe(true)
  })
})
