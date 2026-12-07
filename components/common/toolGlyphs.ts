import {
  AxeIcon,
  DrillIcon,
  HammerIcon,
  PaintRollerIcon,
  ShovelIcon,
  TapeMeasureIcon,
  WrenchIcon,
} from '@hugeicons/core-free-icons'
import type { IconData } from './Icon'

/**
 * What GlyphField's pattern is made of on the home hero and the auth pages' brand panel:
 * tools, the things neighbours lend each other. A module constant, so the field draws its
 * sprites once.
 */
export const TOOL_GLYPHS: readonly IconData[] = [
  DrillIcon,
  HammerIcon,
  WrenchIcon,
  AxeIcon,
  ShovelIcon,
  PaintRollerIcon,
  TapeMeasureIcon,
]

/** The cell size for tools, in rem: they need more room than the marks to be recognisable. */
export const TOOL_CELL_REM = 1.25
