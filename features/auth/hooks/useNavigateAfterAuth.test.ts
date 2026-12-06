import { describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'

const replace = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }))

import { useNavigateAfterAuth } from './useNavigateAfterAuth'

describe('useNavigateAfterAuth', () => {
  it("gives finalize a navigate callback that replaces the page with the destination", async () => {
    const { result } = renderHook(() => useNavigateAfterAuth('/requests'))
    await result.current({ decorateUrl: (url) => url })
    expect(replace).toHaveBeenCalledWith('/requests')
  })
})
