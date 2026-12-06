import type { ImageProps } from 'next/image'

// next/image-only props that are not valid <img> attributes.
const NEXT_ONLY_PROPS = ['fill', 'unoptimized', 'priority', 'preload'] as const

export default function MockImage({ src, alt, width, height, ...rest }: ImageProps) {
  const props: Record<string, unknown> = { ...rest }
  for (const key of NEXT_ONLY_PROPS) delete props[key]
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={typeof src === 'string' ? src : ''}
      alt={alt}
      width={width as number}
      height={height as number}
      {...props}
    />
  )
}
