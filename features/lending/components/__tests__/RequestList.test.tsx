import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { RequestList, RequestListSkeleton } from '../RequestList'

describe('RequestList', () => {
  it('sets each row on its own muted panel, with no outline or dividers', () => {
    render(
      <RequestList>
        <li>One</li>
        <li>Two</li>
      </RequestList>,
    )
    const list = screen.getByRole('list')
    expect(list).toHaveClass('flex', 'flex-col', 'gap-2', '*:rounded-2xl', '*:bg-muted')
    expect(list.className).not.toMatch(/\bborder\b|divide-|bg-card/)
  })

  it('caps its own width and centers, so the pages can leave empty states full width', () => {
    render(<RequestList>{null}</RequestList>)
    expect(screen.getByRole('list')).toHaveClass('mx-auto', 'w-full', 'max-w-4xl')
    render(<RequestListSkeleton />)
    expect(screen.getByTestId('request-list-skeleton')).toHaveClass('mx-auto', 'w-full', 'max-w-4xl')
  })

  it('shapes its skeleton the same way', () => {
    render(<RequestListSkeleton rows={2} />)
    const skeleton = screen.getByTestId('request-list-skeleton')
    expect(skeleton.className).not.toMatch(/\bborder\b|divide-|bg-card/)
    expect(skeleton.children).toHaveLength(2)
    for (const row of skeleton.children) expect(row).toHaveClass('rounded-2xl', 'bg-muted')
  })
})
