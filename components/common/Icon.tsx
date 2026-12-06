import { HugeiconsIcon, type HugeiconsIconProps, type IconSvgElement } from '@hugeicons/react'

/** An icon's data from `@hugeicons/core-free-icons`, e.g. `Search01Icon`. */
export type IconData = IconSvgElement

/**
 * A Hugeicons icon. Decorative by default (`aria-hidden`), since icons here sit next to
 * text; for one that stands alone, pass `aria-hidden={false}`, `role="img"` and an
 * `aria-label`. Size it with `size-*` classes; it draws in `currentColor`.
 *
 * ```tsx
 * import { Search01Icon } from '@hugeicons/core-free-icons'
 * <Icon icon={Search01Icon} className="size-4 text-muted-foreground" />
 * ```
 */
export function Icon({ 'aria-hidden': ariaHidden = true, ...props }: HugeiconsIconProps) {
  return <HugeiconsIcon aria-hidden={ariaHidden} {...props} />
}
