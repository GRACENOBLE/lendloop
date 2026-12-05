import { describe, expect, it } from 'vitest'
import {
  AVAILABILITY_LABELS,
  CATEGORIES,
  CATEGORY_ICONS,
  CATEGORY_LABELS,
  CONDITIONS,
  CONDITION_LABELS,
  LOAN_STATUS_LABELS,
  isToolCategory,
} from './labels'

describe('lending labels', () => {
  it('lists every category once, with a label and an icon', () => {
    expect(CATEGORIES).toEqual([
      'power_tools',
      'hand_tools',
      'garden',
      'kitchen',
      'camping',
      'cleaning',
      'other',
    ])
    for (const category of CATEGORIES) {
      expect(CATEGORY_LABELS[category]).toMatch(/^[A-Z]/)
      expect(CATEGORY_ICONS[category]).toBeTruthy()
    }
    expect(CATEGORY_LABELS.power_tools).toBe('Power tools')
  })

  it('labels conditions, loan statuses and availability', () => {
    expect(CONDITIONS).toEqual(['like_new', 'good', 'fair', 'worn'])
    expect(CONDITION_LABELS.like_new).toBe('Like new')
    expect(LOAN_STATUS_LABELS).toEqual({
      pending: 'Pending',
      approved: 'Approved',
      declined: 'Declined',
      returned: 'Returned',
    })
    expect(AVAILABILITY_LABELS).toEqual({ available: 'Available', on_loan: 'On loan' })
  })

  it('recognizes category values', () => {
    expect(isToolCategory('garden')).toBe(true)
    expect(isToolCategory('Garden')).toBe(false)
    expect(isToolCategory(null)).toBe(false)
  })
})
