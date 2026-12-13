import logoDarkAvif from '../assets/logo-mark-dark.avif'
import logoDarkUrl from '../assets/logo-mark-dark.png'
import logoDarkWebp from '../assets/logo-mark-dark.webp'
import logoLightAvif from '../assets/logo-mark.avif'
import logoLightUrl from '../assets/logo-mark.png'
import logoLightWebp from '../assets/logo-mark.webp'
import type { Lang } from '../i18n/translations'

/*
 * Denttag crowned-molar mark in the design-system palette: slate #303841 + teal #76ABAE on light,
 * canvas #F5F5F5 + teal on dark. Served as AVIF -> WebP -> PNG.
 * All logo files are generated from clients/web/brand/logo-master.png by
 * `python clients/web/scripts/brand-icons.py`; edit the palette there, not here.
 */

const DEFAULT_MARK_SIZE = 38

export type BrandMarkVariant = 'auto' | 'light' | 'dark' | 'tile'

interface BrandMarkProps {
  size?: number
  variant?: BrandMarkVariant
  className?: string
  priority?: boolean
}

function ModernLogoPicture({
  theme,
  alt,
  ariaHidden,
  width,
  height,
  className,
  style,
  priority,
}: {
  theme: 'light' | 'dark'
  alt: string
  ariaHidden?: boolean
  width: number
  height: number
  className: string
  style?: React.CSSProperties
  priority?: boolean
}) {
  const avif = theme === 'dark' ? logoDarkAvif : logoLightAvif
  const webp = theme === 'dark' ? logoDarkWebp : logoLightWebp
  const png = theme === 'dark' ? logoDarkUrl : logoLightUrl

  return (
    <picture className={className} style={style}>
      <source srcSet={avif} type="image/avif" />
      <source srcSet={webp} type="image/webp" />
      <img
        src={png}
        alt={alt}
        aria-hidden={ariaHidden}
        width={width}
        height={height}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={priority ? 'high' : 'auto'}
        className="h-full w-full object-contain select-none"
        draggable={false}
      />
    </picture>
  )
}

/** Denttag mark. `auto` swaps the light/dark artwork with CSS so theme changes never flicker. */
export function BrandMark({ size = DEFAULT_MARK_SIZE, variant = 'auto', className = '', priority = true }: BrandMarkProps) {
  if (variant === 'tile') {
    const innerSize = Math.round(size * 0.8)
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-2xl bg-white ring-1 ring-[#303841]/10 ${className}`}
        style={{ width: size, height: size }}
      >
        <ModernLogoPicture
          theme="light"
          alt="Denttag"
          width={innerSize}
          height={innerSize}
          style={{ width: innerSize, height: innerSize }}
          className="inline-block shrink-0"
          priority={priority}
        />
      </span>
    )
  }

  if (variant === 'light' || variant === 'dark') {
    return (
      <ModernLogoPicture
        theme={variant}
        alt="Denttag"
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className={`inline-block shrink-0 ${className}`}
        priority={priority}
      />
    )
  }

  // 'auto': pure CSS swap via [data-theme='dark'] so theme toggles have zero flicker
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center ${className}`}
      style={{ width: size, height: size }}
    >
      <ModernLogoPicture
        theme="light"
        alt="Denttag"
        width={size}
        height={size}
        className="brand-logo-light h-full w-full"
        priority={priority}
      />
      <ModernLogoPicture
        theme="dark"
        alt=""
        ariaHidden
        width={size}
        height={size}
        className="brand-logo-dark h-full w-full"
        priority={false}
      />
    </span>
  )
}

/** Product wordmark. The second half takes the mark's teal (AA-safe solid tone on light). */
export function BrandWordmark({ lang }: { lang: Lang }) {
  if (lang === 'ar') {
    return (
      <span className="tracking-tight">
        دنت <span className="text-teal-solid">تاج</span>
      </span>
    )
  }
  return (
    <span aria-label="Denttag" className="tracking-tight" style={{ whiteSpace: 'nowrap' }}>
      <span>Dent</span>
      <span className="text-teal-solid">tag</span>
    </span>
  )
}
