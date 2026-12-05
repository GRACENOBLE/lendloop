/**
 * A bloom of silk ribbons rising from the bottom center of the hero, lit from below. Each
 * petal is the same crescent ribbon whose tip curls back on itself, a loop, after the
 * LendLoop mark, turned and sized into a fan. Purely decorative: an inline SVG the hero
 * clips to its rounded corners and puts its content on top of.
 */

/** Silk colors: the base lit pale, a dark middle, the tip catching light again. */
const SILKS = {
  blue: ['#d9e0ff', '#5a6cff', '#2a2fb8', '#3b46d6', '#8f9cff'],
  violet: ['#e6dcff', '#8a6cff', '#3d26a8', '#5a3fd6', '#b9a6ff'],
  azure: ['#dcebff', '#4f8dff', '#1a43c4', '#2a63e8', '#9cc2ff'],
} as const
const SILK_STOPS = [0, 0.18, 0.5, 0.8, 1]

type Silk = keyof typeof SILKS

/** Back to front: the outer petals lean furthest, the small ones in front fill the heart. */
const PETALS: { angle: number; size: number; mirrored: boolean; silk: Silk }[] = [
  { angle: -60, size: 0.8, mirrored: false, silk: 'violet' },
  { angle: 63, size: 0.78, mirrored: true, silk: 'violet' },
  { angle: -40, size: 0.95, mirrored: false, silk: 'blue' },
  { angle: 42, size: 0.93, mirrored: true, silk: 'azure' },
  { angle: -20, size: 1.05, mirrored: false, silk: 'azure' },
  { angle: 22, size: 1.02, mirrored: true, silk: 'blue' },
  { angle: -4, size: 1.08, mirrored: false, silk: 'blue' },
  { angle: 6, size: 1, mirrored: true, silk: 'violet' },
  { angle: -30, size: 0.66, mirrored: false, silk: 'violet' },
  { angle: 32, size: 0.64, mirrored: true, silk: 'azure' },
  { angle: -8, size: 0.6, mirrored: true, silk: 'azure' },
]

/** The petal: from its base at 0,0 it sweeps up and left, and its tip curls back in. */
const RIBBON =
  'M0,0 C-95,-60 -205,-170 -190,-295 C-180,-372 -98,-422 -12,-400 C8,-395 12,-381 -2,-373 C-52,-356 -80,-326 -72,-284 C-60,-200 -12,-110 0,0 Z'
/** The ribbon's inner, folded edge, which catches the light. */
const RIM = 'M-2,-373 C-52,-356 -80,-326 -72,-284 C-60,-200 -12,-110 0,0'

export function HeroBloom() {
  return (
    <div data-slot="hero-bloom" aria-hidden="true" className="pointer-events-none absolute inset-0">
      <svg
        viewBox="-600 -440 1200 440"
        className="absolute bottom-0 left-1/2 w-[28rem] -translate-x-1/2 sm:w-[44rem] lg:w-[50rem]"
        focusable="false"
      >
        <defs>
          <radialGradient id="bloom-halo" cx="0" cy="0" r="560" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#3b5bfd" stopOpacity="0.5" />
            <stop offset="0.5" stopColor="#3730a3" stopOpacity="0.14" />
            <stop offset="1" stopColor="#1e1b4b" stopOpacity="0" />
          </radialGradient>
          {Object.entries(SILKS).map(([name, colors]) => (
            <linearGradient key={name} id={`bloom-silk-${name}`} x1="0.1" y1="1" x2="0.9" y2="0">
              {colors.map((color, i) => (
                <stop key={color} offset={SILK_STOPS[i]} stopColor={color} />
              ))}
            </linearGradient>
          ))}
          <linearGradient id="bloom-rim" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f6f5ff" />
            <stop offset="0.6" stopColor="#d4d8ff" stopOpacity="0.55" />
            <stop offset="1" stopColor="#d4d8ff" stopOpacity="0" />
          </linearGradient>
          {/* Each petal casts a soft shadow on the one behind it. */}
          <filter id="bloom-shade" x="-50%" y="-50%" width="200%" height="200%">
            <feDropShadow dx="5" dy="0" stdDeviation="9" floodColor="#03031a" floodOpacity="0.6" />
          </filter>
          <path id="bloom-ribbon" d={RIBBON} />
          <path id="bloom-rim-line" d={RIM} fill="none" stroke="url(#bloom-rim)" strokeWidth="2" />
        </defs>

        <ellipse cx="0" cy="0" rx="600" ry="440" fill="url(#bloom-halo)" />
        {/* The base sits below the edge, so the petals rise out of it. */}
        <g transform="translate(0 80)" filter="url(#bloom-shade)">
          {PETALS.map(({ angle, size, mirrored, silk }) => (
            <g key={`${angle}-${size}`} transform={`rotate(${angle}) scale(${mirrored ? -size : size} ${size})`}>
              <use href="#bloom-ribbon" fill={`url(#bloom-silk-${silk})`} />
              <use href="#bloom-rim-line" />
            </g>
          ))}
        </g>
      </svg>
    </div>
  )
}
