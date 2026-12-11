import logoDarkUrl from '../assets/logo-mark-dark.png'
import logoLightUrl from '../assets/logo-mark.png'
import type { Lang } from '../i18n/translations'

/*
 * Denttag brand identity: the split Navy (#112B47) & Emerald-Teal (#03AB96) crowned molar mark
 * with subtle digital CAD/CAM crosshair nodes.
 * - Light mode uses the authentic Deep Navy + Emerald-Teal artwork (src/assets/logo-mark.png).
 * - Dark mode automatically swaps to the luminous Pearl-Ice + Emerald-Teal variant (src/assets/logo-mark-dark.png)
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
}

/** Official Denttag crowned-molar mark with automatic Light/Dark adaptation. */
export function BrandMark({ size = DEFAULT_MARK_SIZE, variant = 'auto', className = '' }: BrandMarkProps) {
  if (variant === 'tile') {
    const innerSize = Math.round(size * 0.8)
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-2xl bg-white shadow-xs ring-1 ring-[#112B47]/10 ${className}`}
        style={{ width: size, height: size }}
      >
        <img
          src={logoLightUrl}
          alt="Denttag"
          width={innerSize}
          height={innerSize}
          className="object-contain select-none"
          draggable={false}
        />
      </span>
    )
  }

  if (variant === 'light' || variant === 'dark') {
    return (
      <img
        src={variant === 'dark' ? logoDarkUrl : logoLightUrl}
        alt="Denttag"
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className={`shrink-0 object-contain select-none ${className}`}
        draggable={false}
      />
    )
  }

  // 'auto': pure CSS swap via [data-theme='dark'] so theme toggles have zero flicker
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center ${className}`}
      style={{ width: size, height: size }}
    >
      <img
        src={logoLightUrl}
        alt="Denttag"
        width={size}
        height={size}
        className="brand-logo-light h-full w-full object-contain select-none"
        draggable={false}
      />
      <img
        src={logoDarkUrl}
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        className="brand-logo-dark h-full w-full object-contain select-none"
        draggable={false}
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
