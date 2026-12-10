import { useId } from 'react'
import type { Lang } from '../i18n/translations'

/*
 * Denttag logo: a molar wearing a crown (Arabic "تاج" = crown), separated from the tooth by a gum line.
 * In the wordmark the molar replaces the double "t" of "denttag": its two cusps are the tops of the t's
 * and its two roots are their stems. Geometry is drawn on an 84 x 100 box whose bottom edge is the baseline.
 * Keep public/icon.svg and scripts/brand-icons.py in step with these paths.
 */
const TOOTH_PATH =
  'M18.5 29 C25 29 30 33.5 30 40 L30 42 C38 44.5 46 44.5 54 42 L54 40 C54 33.5 59 29 65.5 29 C72 29 77 33.5 77 40 L77 43 C81.5 43.5 84 46 84 50 C84 55 80 58 77 62 C76 72 75.5 84 74 92 C73 97 70 100 65.5 100 C61 100 58 97 57.5 92 C57 84 56.5 74 52 68 C49 64.5 45 63 42 63 C39 63 35 64.5 32 68 C27.5 74 27 84 26.5 92 C26 97 23 100 18.5 100 C14 100 11 97 10 92 C8.5 84 8 72 7 62 C4 58 0 55 0 50 C0 46 2.5 43.5 7 43 L7 40 C7 33.5 12 29 18.5 29 Z'
/** Area above the gum line: everything inside it is the crown. */
const CROWN_CLIP_PATH = 'M-5 0 H90 V53 Q42 63 -5 53 Z'
/** The gum line itself, cut out of the tooth as a thin gap. */
const GUM_LINE_PATH = 'M-5 54.5 Q42 64.5 90 54.5'
const GUM_LINE_WIDTH = 3.2

const BRAND_INK = '#303841'
const BRAND_CORAL = '#FF5722'
const TOOTH_LIGHT = '#F6F5F2'
const DEFAULT_MARK_SIZE = 38

/** The crowned molar on its own, in 84 x 100 units. */
function CrownedMolar({ toothFill, crownFill }: { toothFill: string; crownFill: string }) {
  // useId returns ids like ":r1:"; strip the colons so they are valid in url(#...): ":r1:" -> "r1", "r1" stays "r1"
  const id = useId().replace(/:/g, '')
  const clipId = `crown-${id}`
  const maskId = `gum-${id}`
  return (
    <>
      <defs>
        <clipPath id={clipId} clipPathUnits="userSpaceOnUse">
          <path d={CROWN_CLIP_PATH} />
        </clipPath>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="-10" y="0" width="110" height="110">
          <rect x="-10" width="110" height="110" fill="#fff" />
          <path d={GUM_LINE_PATH} fill="none" stroke="#000" strokeWidth={GUM_LINE_WIDTH} />
        </mask>
      </defs>
      <g mask={`url(#${maskId})`}>
        <path d={TOOTH_PATH} fill={toothFill} />
        <path d={TOOTH_PATH} fill={crownFill} clipPath={`url(#${clipId})`} />
      </g>
    </>
  )
}

interface BrandMarkProps {
  size?: number
}

/** App icon: the crowned molar on a rounded ink tile. */
export function BrandMark({ size = DEFAULT_MARK_SIZE }: BrandMarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label="Denttag" className="shrink-0">
      <rect width="120" height="120" rx="28" fill={BRAND_INK} />
      <g transform="translate(18 3)">
        <CrownedMolar toothFill={TOOTH_LIGHT} crownFill={BRAND_CORAL} />
      </g>
    </svg>
  )
}

/**
 * Product name lockup. Arabic: "دنت" + coral "تاج". English: "den" + crowned molar (the "tt") + "ag",
 * sized in em so it follows the surrounding text.
 */
export function BrandWordmark({ lang }: { lang: Lang }) {
  if (lang === 'ar') {
    return (
      <span>
        دنت <span style={{ color: BRAND_CORAL }}>تاج</span>
      </span>
    )
  }
  return (
    <span aria-label="Denttag" style={{ whiteSpace: 'nowrap' }}>
      <span aria-hidden="true">den</span>
      <svg
        aria-hidden="true"
        viewBox="0 0 84 100"
        style={{ display: 'inline-block', height: '1em', width: '0.84em', verticalAlign: 'baseline', margin: '0 0.02em' }}
      >
        <CrownedMolar toothFill="currentColor" crownFill={BRAND_CORAL} />
      </svg>
      <span aria-hidden="true">ag</span>
    </span>
  )
}
