import {
  CookingPotIcon,
  DrillIcon,
  HammerIcon,
  PackageIcon,
  Plant02Icon,
  SprayCanIcon,
  TentIcon,
} from '@hugeicons/core-free-icons'
import type { IconData } from '@/components/common/Icon'
import type { LoanStatus } from '@/convex/loans'
import type { ToolCategory, ToolCondition, ToolSummary } from '@/convex/tools'

export type Availability = ToolSummary['availability']

/** Categories in the order they appear in filters and selects. */
export const CATEGORIES = [
  'power_tools',
  'hand_tools',
  'garden',
  'kitchen',
  'camping',
  'cleaning',
  'other',
] as const satisfies readonly ToolCategory[]

export const CATEGORY_LABELS: Record<ToolCategory, string> = {
  power_tools: 'Power tools',
  hand_tools: 'Hand tools',
  garden: 'Garden',
  kitchen: 'Kitchen',
  camping: 'Camping',
  cleaning: 'Cleaning',
  other: 'Other',
}

/** Shown in place of a photo when a tool has none. */
export const CATEGORY_ICONS: Record<ToolCategory, IconData> = {
  power_tools: DrillIcon,
  hand_tools: HammerIcon,
  garden: Plant02Icon,
  kitchen: CookingPotIcon,
  camping: TentIcon,
  cleaning: SprayCanIcon,
  other: PackageIcon,
}

export const CONDITIONS = ['like_new', 'good', 'fair', 'worn'] as const satisfies readonly ToolCondition[]

export const CONDITION_LABELS: Record<ToolCondition, string> = {
  like_new: 'Like new',
  good: 'Good',
  fair: 'Fair',
  worn: 'Worn',
}

export const LOAN_STATUS_LABELS: Record<LoanStatus, string> = {
  pending: 'Pending',
  approved: 'Approved',
  declined: 'Declined',
  returned: 'Returned',
}

export const AVAILABILITY_LABELS: Record<Availability, string> = {
  available: 'Available',
  on_loan: 'On loan',
}

export function isToolCategory(value: unknown): value is ToolCategory {
  return typeof value === 'string' && (CATEGORIES as readonly string[]).includes(value)
}
