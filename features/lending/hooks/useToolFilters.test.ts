import { describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { withNuqsTestingAdapter, type UrlUpdateEvent } from 'nuqs/adapters/testing'
import { useToolFilters } from './useToolFilters'

function setup(searchParams = '') {
  const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>()
  const hook = renderHook(() => useToolFilters(), {
    wrapper: withNuqsTestingAdapter({ searchParams, onUrlUpdate }),
  })
  return { ...hook, onUrlUpdate }
}

describe('useToolFilters', () => {
  it('has no filters by default', () => {
    const { result } = setup()
    expect(result.current).toMatchObject({ category: null, search: '', args: {} })
  })

  it('reads ?category= and ?q= from the URL', () => {
    const { result } = setup('?category=garden&q=%20rake%20')
    expect(result.current).toMatchObject({
      category: 'garden',
      search: 'rake',
      args: { category: 'garden', search: 'rake' },
    })
  })

  it('ignores an unknown category', () => {
    const { result } = setup('?category=boats')
    expect(result.current.category).toBeNull()
    expect(result.current.args).toEqual({})
  })

  it('writes the category to the URL', async () => {
    const { result, onUrlUpdate } = setup()
    await act(() => result.current.setCategory('kitchen'))
    expect(result.current.args).toEqual({ category: 'kitchen' })
    expect(onUrlUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ queryString: '?category=kitchen' }))
  })

  it('writes a trimmed search to the URL and drops a blank one', async () => {
    const { result, onUrlUpdate } = setup('?q=saw')
    await act(() => result.current.setSearch('  ladder '))
    expect(result.current.search).toBe('ladder')
    expect(onUrlUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ queryString: '?q=ladder' }))

    await act(() => result.current.setSearch('   '))
    expect(result.current.search).toBe('')
    expect(result.current.args).toEqual({})
    expect(onUrlUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ queryString: '' }))
  })
})
