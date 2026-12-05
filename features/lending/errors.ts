import { ConvexError } from 'convex/values'

const DEFAULT_MESSAGE = 'Something went wrong. Please try again.'

/**
 * A message to show for a failed Convex call. Expected failures are thrown as
 * `ConvexError({ code, message })`; anything else gets a generic message so internal
 * details never reach the screen.
 */
export function errorMessage(err: unknown, fallback: string = DEFAULT_MESSAGE): string {
  if (err instanceof ConvexError) {
    const data: unknown = err.data
    if (typeof data === 'object' && data !== null && 'message' in data && typeof data.message === 'string') {
      const message = data.message
      return message.charAt(0).toUpperCase() + message.slice(1)
    }
  }
  return fallback
}
