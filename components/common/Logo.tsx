import Link from 'next/link'
import { cn } from '@/lib/utils'

/*
 * The mark: an infinity loop made of two arms whose hands meet in the middle, white on a
 * dark circle. The two fill paths are the arms; the CUT path is drawn over them in the
 * circle's color, which separates the fingers and wrists. Its stroke is 6 viewBox units
 * (the export had 1) so the fingers still read at header size.
 *
 * The loop is drawn turned 45° so it rises to the right: the paths keep the export's
 * horizontal coordinates (408 × 203) and TURN rotates them about the loop's center
 * (204, 101.5). Turned, its tips reach 203.3 units from that center. The circle, centered
 * there too, has a radius of 275, so the tips come about 74% of the way to the edge: a thin
 * diagonal band can come that close without crowding, and the loop stays as big as it can.
 * VIEW_BOX is the circle's bounds. The svg is overflow-visible: at a fractional size (1.75rem
 * on a scaled-up screen) Chrome snaps the box's edges to whole pixels, and a hidden overflow
 * would shave the circle's edge on that side.
 */
const ARMS = [
  'M134.003 126.011L113.503 136.511C109.903 129.711 120.337 122.01 126.003 119.01L92.5034 135.511C88.0034 137.511 84.0034 130.01 88.5034 127.51C83.5034 130.288 79.0034 120.51 84.0034 118.01C79.0034 120.51 74.0034 111.51 80.0034 109.01C73.9995 111.51 71.9995 103.51 76.5034 101.01L261.5 10.9967C310 -13.0001 355.614 9.99201 372.503 26.0105C421 71.9961 415.899 136.873 372.503 176.51C331.932 213.568 274.5 207.5 238.503 176.51L278.003 156.51C278.003 156.51 309.5 174.24 336.003 156.51C410 107.01 346 15.9998 282.503 43.0105L139.503 110.01L134.003 126.011Z',
  'M273.486 76.5681L293.986 66.0681C297.586 72.8681 287.153 80.5682 281.486 83.5682L314.986 67.0681C319.486 65.0681 323.486 72.5682 318.986 75.0682C323.986 72.2904 328.486 82.0682 323.486 84.5682C328.486 82.0682 333.486 91.0682 327.486 93.5682C333.49 91.0682 335.49 99.0682 330.986 101.568L145.99 191.582C97.4898 215.579 51.8753 192.587 34.9861 176.568C-13.5102 130.583 -8.40988 65.7061 34.9861 26.0682C75.5573 -10.9896 132.99 -4.92113 168.986 26.0682L129.486 46.0682C129.486 46.0682 97.9898 28.3384 71.4861 46.0682C-2.51016 95.5682 61.4898 186.579 124.986 159.568L267.986 92.5682L273.486 76.5681Z',
]
const CUT =
  'M129.003 98.0105C122.603 104.81 124.337 114.844 126.003 119.01C120.337 122.01 109.903 129.711 113.503 136.511L134.003 126.011L139.503 110.01L282.503 43.0105C346 15.9998 410 107.01 336.003 156.51C309.5 174.24 278.003 156.51 278.003 156.51L238.503 176.51C274.5 207.5 331.932 213.568 372.503 176.51C415.899 136.873 421 71.9961 372.503 26.0105C355.614 9.99201 310 -13.0001 261.5 10.9967L76.5034 101.01C71.9995 103.51 73.9995 111.51 80.0034 109.01M84.0034 118.01C79.0034 120.51 74.0034 111.51 80.0034 109.01L102.503 98.0105M111.503 115.51L88.5034 127.51C83.5034 130.288 79.0034 120.51 84.0034 118.01L106.503 107.01M88.5034 127.51C84.0034 130.01 88.0034 137.511 92.5034 135.511L126.003 119.01M278.486 104.568C284.886 97.7682 283.153 87.7348 281.486 83.5682C287.153 80.5682 297.586 72.8681 293.986 66.0681L273.486 76.5681L267.986 92.5682L124.986 159.568C61.4898 186.579 -2.51016 95.5682 71.4861 46.0682C97.9898 28.3384 129.486 46.0682 129.486 46.0682L168.986 26.0682C132.99 -4.92113 75.5573 -10.9896 34.9861 26.0682C-8.40988 65.7061 -13.5102 130.583 34.9861 176.568C51.8753 192.587 97.4898 215.579 145.99 191.582L330.986 101.568C335.49 99.0682 333.49 91.0682 327.486 93.5682M323.486 84.5682C328.486 82.0682 333.486 91.0682 327.486 93.5682L304.986 104.568M295.986 87.0682L318.986 75.0682C323.986 72.2904 328.486 82.0682 323.486 84.5682L300.986 95.5682M318.986 75.0682C323.486 72.5682 319.486 65.0681 314.986 67.0681L281.486 83.5682'

const TURN = 'rotate(-45 204 101.5)'
const CENTER = { x: 204, y: 101.5 }
const RADIUS = 275
const VIEW_BOX = `${CENTER.x - RADIUS} ${CENTER.y - RADIUS} ${2 * RADIUS} ${2 * RADIUS}`

const TONES = {
  /** A dark circle with a white loop on light surfaces; dark mode flips primary, so it inverts there. */
  default: { badge: 'fill-primary', mark: 'fill-primary-foreground', cut: 'stroke-primary' },
  /** A light circle with a dark loop, on dark panels (`bg-primary`) such as the sign-in page's. */
  inverted: { badge: 'fill-primary-foreground', mark: 'fill-primary', cut: 'stroke-primary-foreground' },
}

export type LogoTone = keyof typeof TONES

interface LogoMarkProps {
  tone?: LogoTone
  className?: string
}

/** The mark alone, a circle. Size it with a height class; decorative, so hidden from assistive tech. */
export function LogoMark({ tone = 'default', className }: LogoMarkProps) {
  const colors = TONES[tone]
  return (
    <svg viewBox={VIEW_BOX} fill="none" aria-hidden="true" className={cn('h-6 w-auto shrink-0 overflow-visible', className)}>
      <circle data-part="badge" cx={CENTER.x} cy={CENTER.y} r={RADIUS} className={colors.badge} />
      <g data-part="turn" transform={TURN}>
        <g data-part="mark" className={colors.mark}>
          {ARMS.map((d) => (
            <path key={d.slice(0, 16)} d={d} />
          ))}
        </g>
        <path
          data-part="cut"
          d={CUT}
          className={colors.cut}
          strokeWidth={6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  )
}

/** The mark and the "LendLoop" wordmark, linking home. Use `tone="inverted"` on dark surfaces. */
export function Logo({ tone = 'default', className }: LogoMarkProps) {
  return (
    <Link
      href="/"
      className={cn(
        'inline-flex items-center gap-2 rounded-md text-sm font-semibold tracking-tight transition-opacity outline-none hover:opacity-80 focus-visible:ring-3 focus-visible:ring-ring/50',
        className,
      )}
    >
      <LogoMark tone={tone} className="h-7" />
      LendLoop
    </Link>
  )
}
