import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { render } from '@testing-library/react'
import Grainient from '../Grainient'

// jsdom has no WebGL: getContext would log "not implemented" and return null.
let getContext: MockInstance<HTMLCanvasElement['getContext']>
beforeEach(() => {
  getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})
afterEach(() => vi.restoreAllMocks())

describe('Grainient', () => {
  it('renders a filled box with a canvas hidden from screen readers', () => {
    const { container } = render(<Grainient className="rounded-xl" data-testid="grainient" />)
    const root = container.firstElementChild
    expect(root).toHaveClass('h-full', 'w-full', 'rounded-xl')
    expect(root).toHaveAttribute('data-testid', 'grainient')
    expect(root?.querySelector('canvas')).toHaveAttribute('aria-hidden', 'true')
  })

  it('stays a plain box without throwing when WebGL2 is unavailable', () => {
    const { container, unmount } = render(<Grainient />)
    expect(getContext).toHaveBeenCalledWith('webgl2', expect.any(Object))
    expect(container.querySelector('canvas')).toBeInTheDocument()
    expect(() => unmount()).not.toThrow()
  })
})
