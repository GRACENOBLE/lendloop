import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'

const lenis = vi.hoisted(() => ({
  stop: vi.fn(),
  start: vi.fn(),
  resize: vi.fn(),
  options: {} as { wrapper?: unknown; content?: unknown },
}))
const lenisProps = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))

vi.mock('lenis/dist/lenis.css', () => ({}))
vi.mock('lenis/react', () => ({
  ReactLenis: ({ children, root, options, ...props }: Record<string, unknown> & { children: React.ReactNode }) => {
    lenisProps.value = { root, options, ...props }
    // A root instance renders nothing of its own; any other wraps its children.
    return root ? <>{children}</> : <div {...props}>{children}</div>
  },
  useLenis: () => lenis,
}))
vi.mock('next/navigation', () => ({ usePathname: () => '/' }))

import { AppScroll, SmoothScroll } from '../SmoothScroll'

const observed: Element[] = []
class FakeResizeObserver {
  observe(target: Element) {
    observed.push(target)
  }
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', FakeResizeObserver)
  observed.length = 0
  lenis.stop.mockClear()
  lenis.start.mockClear()
  lenis.resize.mockClear()
  lenis.options = { wrapper: window, content: document.documentElement }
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

  it('re-measures the page height once mounted, watching <body> (which grows with the page, unlike <html>)', async () => {
    render(<SmoothScroll>page</SmoothScroll>)
    await waitFor(() => expect(lenis.resize).toHaveBeenCalled())
    expect(observed).toContain(document.body)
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

describe('AppScroll', () => {
  it("is its own Lenis instance on the signed-in card's scroll area, without data-lenis-prevent", () => {
    render(
      <AppScroll className="flex-1">
        <p>Board</p>
      </AppScroll>,
    )
    expect(screen.getByText('Board')).toBeInTheDocument()
    expect(lenisProps.value.root).toBeFalsy()
    expect(lenisProps.value.options).toMatchObject({ lerp: 0.1, allowNestedScroll: true })
    const area = document.querySelector('[data-app-scroll]')
    expect(area).toHaveClass('flex-1', 'overflow-y-auto')
    expect(area).not.toHaveAttribute('data-lenis-prevent')
  })

  it('re-measures whenever its own content or the area resizes, so late content never cuts the scroll short', async () => {
    const wrapper = document.createElement('div')
    const content = document.createElement('div')
    lenis.options = { wrapper, content }
    render(<AppScroll>page</AppScroll>)
    await waitFor(() => expect(lenis.resize).toHaveBeenCalled())
    expect(observed).toEqual(expect.arrayContaining([content, wrapper]))
    expect(observed).not.toContain(document.body)
  })

  it('pauses while a dialog or menu is open, like the page', async () => {
    render(<AppScroll>page</AppScroll>)
    await act(async () => document.body.setAttribute('data-scroll-locked', '1'))
    await waitFor(() => expect(lenis.stop).toHaveBeenCalled())
  })

  it("stretches Lenis's content element to the area's height, as a flex column, so a page can center in it", () => {
    render(<AppScroll>page</AppScroll>)
    expect(document.querySelector('[data-app-scroll]')).toHaveClass('*:flex', '*:min-h-full', '*:flex-col')
  })

  it("keeps its scroll position while paused: hidden, not Lenis's clip, which shows the top", () => {
    render(<AppScroll>page</AppScroll>)
    expect(document.querySelector('[data-app-scroll]')).toHaveClass('[&.lenis-stopped]:overflow-hidden!')
  })
})
