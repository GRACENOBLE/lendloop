import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useDebouncedValue } from './useDebouncedValue'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('useDebouncedValue', () => {
  it('starts with the value it is given', () => {
    const { result } = renderHook(() => useDebouncedValue('drill', 150))
    expect(result.current).toBe('drill')
  })

  it('follows the value once it has held still for the delay', () => {
    const { result, rerender } = renderHook(({ value }) => useDebouncedValue(value, 150), {
      initialProps: { value: 'd' },
    })
    rerender({ value: 'dr' })
    act(() => vi.advanceTimersByTime(100))
    rerender({ value: 'dri' })
    act(() => vi.advanceTimersByTime(100))
    expect(result.current).toBe('d')

    act(() => vi.advanceTimersByTime(50))
    expect(result.current).toBe('dri')
  })
})
