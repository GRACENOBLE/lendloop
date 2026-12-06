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
    expect(result.current).toMatchObject({ categories: [], category: null, filterCount: 0, search: '', args: {} })
  })

  it('reads ?category= and ?q= from the URL', () => {
    const { result } = setup('?category=garden&q=%20rake%20')
    expect(result.current).toMatchObject({
      categories: ['garden'],
      category: 'garden',
      filterCount: 1,
      search: 'rake',
      args: { categories: ['garden'], search: 'rake' },
    })
  })

  it('reads several categories, comma-separated, and counts them as filters', () => {
    const { result } = setup('?category=garden,kitchen')
    expect(result.current).toMatchObject({
      categories: ['garden', 'kitchen'],
      // The home page's list picks one category, so with several it shows none picked.
      category: null,
      filterCount: 2,
      args: { categories: ['garden', 'kitchen'] },
    })
  })

  it('ignores unknown categories', () => {
    expect(setup('?category=boats').result.current).toMatchObject({ categories: [], args: {} })
    expect(setup('?category=boats,garden').result.current.categories).toEqual(['garden'])
  })

  it('picks a single category for the home page list, or clears it', async () => {
    const { result, onUrlUpdate } = setup('?category=garden,kitchen')
    await act(() => result.current.setCategory('camping'))
    expect(result.current.args).toEqual({ categories: ['camping'] })
    expect(onUrlUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ queryString: '?category=camping' }))

    await act(() => result.current.setCategory(null))
    expect(result.current.args).toEqual({})
    expect(onUrlUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ queryString: '' }))
  })

  it('toggles categories in and out, in the order of the category list', async () => {
    const { result, onUrlUpdate } = setup('?category=kitchen')
    await act(() => result.current.toggleCategory('garden'))
    expect(result.current.categories).toEqual(['garden', 'kitchen'])
    expect(onUrlUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ queryString: '?category=garden,kitchen' }))

    await act(() => result.current.toggleCategory('kitchen'))
    await act(() => result.current.toggleCategory('garden'))
    expect(result.current.categories).toEqual([])
    expect(onUrlUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ queryString: '' }))
  })

  it('clears every category and keeps the search', async () => {
    const { result, onUrlUpdate } = setup('?category=garden,kitchen&q=rake')
    await act(() => result.current.clearCategories())
    expect(result.current.args).toEqual({ search: 'rake' })
    expect(onUrlUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ queryString: '?q=rake' }))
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
