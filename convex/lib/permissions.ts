import type { Doc } from '../_generated/dataModel'
import { isAdmin } from './auth'

/**
 * Listing rules, the single source of truth for both the mutations that enforce them
 * (`tools.update`, `tools.remove`) and the flags `tools.get` returns to the UI.
 * `user` is the caller's stored `users` row, or null when signed out or not stored yet.
 */

type Caller = Pick<Doc<'users'>, '_id' | 'role'> | null
type Listing = Pick<Doc<'tools'>, 'ownerId'>

/** Only the owner edits a listing. Admins can't edit other people's listings. */
export function canEditTool(user: Caller, tool: Listing): boolean {
  return user !== null && tool.ownerId === user._id
}

/** The owner or an admin can remove a listing. */
export function canRemoveTool(user: Caller, tool: Listing): boolean {
  return canEditTool(user, tool) || isAdmin(user)
}
