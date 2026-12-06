import { describe, expect, it } from 'vitest'
import { ConvexError } from 'convex/values'
import { errorMessage } from './errors'

describe('errorMessage', () => {
  it('uses the message of a ConvexError', () => {
    const err = new ConvexError({ code: 'conflict', message: 'this tool is already on loan' })
    expect(errorMessage(err)).toBe('This tool is already on loan')
  })

  it('falls back to a friendly default for other errors', () => {
    expect(errorMessage(new Error('[CONVEX M(loans:request)] Server Error'))).toBe(
      'Something went wrong. Please try again.',
    )
    expect(errorMessage('boom', 'Could not save')).toBe('Could not save')
  })
})
