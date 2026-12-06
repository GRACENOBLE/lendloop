/**
 * Convex document ids are 31–37 characters of lowercase base32 (no i, l, o or u).
 * Checking the shape before calling a query keeps a mistyped URL from making the query
 * throw an argument validation error. A well-shaped id for another table can still fail;
 * the route's error boundary handles that.
 */
const CONVEX_ID = /^[0-9a-hjkmnp-tv-z]{31,37}$/

export function isConvexIdShape(value: string): boolean {
  return CONVEX_ID.test(value)
}
