import logoDarkAvif from '../assets/logo-mark-dark.avif'
import logoDarkUrl from '../assets/logo-mark-dark.png'
import logoDarkWebp from '../assets/logo-mark-dark.webp'
import logoLightAvif from '../assets/logo-mark.avif'
import logoLightUrl from '../assets/logo-mark.png'
import logoLightWebp from '../assets/logo-mark.webp'
import type { Lang } from '../i18n/translations'

/*
 * Denttag brand identity: the split Navy (#112B47) & Emerald-Teal (#03AB96) crowned molar mark
 * with subtle digital CAD/CAM crosshair nodes.
 * - Delivered via <picture> in AVIF (~14 KB, -66%) -> WebP (~20 KB, -51%) -> PNG fallback.
 * - Light mode uses the authentic Deep Navy + Emerald-Teal artwork (src/assets/logo-mark.*).
 * - Dark mode automatically swaps to the luminous Pearl-Ice + Emerald-Teal variant (src/assets/logo-mark-dark.*)
 *   so the mark stays razor-sharp against dark canvases and hero gradients.
 * Keep public/icon.svg, public/icons/*, and scripts/brand-icons.py in sync via `python clients/web/scripts/brand-icons.py`.
 */

const BRAND_TEAL = '#03AB96'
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

/** Official Denttag crowned-molar mark with AVIF/WebP delivery & automatic Light/Dark adaptation. */
export function BrandMark({ size = DEFAULT_MARK_SIZE, variant = 'auto', className = '', priority = true }: BrandMarkProps) {
  if (variant === 'tile') {
    const innerSize = Math.round(size * 0.8)
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-2xl bg-white shadow-xs ring-1 ring-[#112B47]/10 ${className}`}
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

/**
 * Product wordmark lockup aligned with the Navy + Emerald-Teal crowned molar identity.
 */
export function BrandWordmark({ lang }: { lang: Lang }) {
  if (lang === 'ar') {
    return (
      <span className="tracking-tight">
        دنت <span style={{ color: BRAND_TEAL }}>تاج</span>
      </span>
    )
  }
  return (
    <span aria-label="Denttag" className="tracking-tight" style={{ whiteSpace: 'nowrap' }}>
      <span>Dent</span>
      <span style={{ color: BRAND_TEAL }}>tag</span>
    </span>
  )
}
