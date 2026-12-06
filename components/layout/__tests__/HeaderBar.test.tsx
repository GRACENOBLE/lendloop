import { afterEach, describe, expect, it } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { HeaderBar } from '../HeaderBar'

function scrollTo(y: number) {
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true })
  window.dispatchEvent(new Event('scroll'))
}

afterEach(() => scrollTo(0))

describe('HeaderBar', () => {
  it('is a sticky banner around its children', () => {
    render(<HeaderBar>LendLoop</HeaderBar>)
    const header = screen.getByRole('banner')
    expect(header).toHaveTextContent('LendLoop')
    expect(header).toHaveClass('sticky', 'top-0')
  })

  it('is see-through at the top of the page, so the hero pattern shows behind it', () => {
    render(<HeaderBar>LendLoop</HeaderBar>)
    const header = screen.getByRole('banner')
    expect(header).toHaveClass('bg-transparent')
    expect(header).not.toHaveClass('bg-primary')
    expect(header).toHaveAttribute('data-scrolled', 'false')
  })

  it('turns solid once the page scrolls, and clear again back at the top', () => {
    render(<HeaderBar>LendLoop</HeaderBar>)
    const header = screen.getByRole('banner')
    act(() => scrollTo(200))
    expect(header).toHaveClass('bg-primary')
    expect(header).toHaveAttribute('data-scrolled', 'true')
    act(() => scrollTo(0))
    expect(header).toHaveClass('bg-transparent')
  })
})
