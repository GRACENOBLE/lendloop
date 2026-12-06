import { afterEach, describe, expect, it } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { HeaderBar } from '../HeaderBar'

function scrollTo(y: number) {
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true })
  window.dispatchEvent(new Event('scroll'))
}

afterEach(() => scrollTo(0))

/** The rounded panel inside the header, around its contents. */
function panel() {
  return screen.getByText('LendLoop')
}

/** The page Container around the panel. */
function container() {
  return panel().parentElement!
}

describe('HeaderBar', () => {
  it('is a sticky banner 0.5rem from the top, its panel rounded like the cards', () => {
    render(<HeaderBar>LendLoop</HeaderBar>)
    const header = screen.getByRole('banner')
    expect(header).toHaveTextContent('LendLoop')
    expect(header).toHaveClass('sticky', 'top-0', 'pt-2')
    expect(panel()).toHaveClass('rounded-xl')
  })

  it('keeps the panel within the page container, level with the content below', () => {
    render(<HeaderBar>LendLoop</HeaderBar>)
    expect(container()).toHaveClass('mx-auto', 'max-w-7xl')
  })

  it('is see-through at the top of the page, so the hero pattern shows behind it', () => {
    render(<HeaderBar>LendLoop</HeaderBar>)
    expect(screen.getByRole('banner')).toHaveAttribute('data-scrolled', 'false')
    expect(panel()).toHaveClass('bg-transparent')
    expect(panel()).not.toHaveClass('bg-muted')
  })

  it('fills its rounded panel once the page scrolls, and clears it again back at the top', () => {
    render(<HeaderBar>LendLoop</HeaderBar>)
    act(() => scrollTo(200))
    expect(screen.getByRole('banner')).toHaveAttribute('data-scrolled', 'true')
    expect(panel()).toHaveClass('bg-muted')
    act(() => scrollTo(0))
    expect(panel()).toHaveClass('bg-transparent')
  })
})
