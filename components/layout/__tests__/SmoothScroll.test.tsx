import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'

const lenis = vi.hoisted(() => ({ stop: vi.fn(), start: vi.fn(), resize: vi.fn() }))
const lenisProps = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))

vi.mock('lenis/dist/lenis.css', () => ({}))
vi.mock('lenis/react', () => ({
  ReactLenis: ({ children, ...props }: { children: React.ReactNode }) => {
    lenisProps.value = props
    return <>{children}</>
  },
  useLenis: () => lenis,
}))
vi.mock('next/navigation', () => ({ usePathname: () => '/' }))

import { SmoothScroll } from '../SmoothScroll'

class FakeResizeObserver {
  observe() {}
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', FakeResizeObserver)
  lenis.stop.mockClear()
  lenis.start.mockClear()
  lenis.resize.mockClear()
})

afterEach(() => {
  document.body.removeAttribute('data-scroll-locked')
  vi.unstubAllGlobals()
})

describe('SmoothScroll', () => {
  it('renders its children inside a root Lenis instance', () => {
    render(
      <SmoothScroll>
        <p>Page</p>
      </SmoothScroll>,
    )
    expect(screen.getByText('Page')).toBeInTheDocument()
    expect(lenisProps.value.root).toBe(true)
  })

  it('lets nested scrollers (dialogs, menus, the sidebar) scroll natively', () => {
    render(<SmoothScroll>page</SmoothScroll>)
    expect(lenisProps.value.options).toMatchObject({ allowNestedScroll: true })
  })

  it('re-measures the page height once mounted', async () => {
    render(<SmoothScroll>page</SmoothScroll>)
    await waitFor(() => expect(lenis.resize).toHaveBeenCalled())
  })

  it('pauses while a dialog or menu locks the page scroll, and resumes after', async () => {
    render(<SmoothScroll>page</SmoothScroll>)
    lenis.start.mockClear()

    await act(async () => document.body.setAttribute('data-scroll-locked', '1'))
    await waitFor(() => expect(lenis.stop).toHaveBeenCalledTimes(1))

    await act(async () => document.body.removeAttribute('data-scroll-locked'))
    await waitFor(() => expect(lenis.start).toHaveBeenCalledTimes(1))
  })
})
