import { useState, type KeyboardEvent } from 'react'
import type { Lang } from '../i18n/translations'

interface ToothDef {
  fdi: string
  x: number
  y: number
  rx: number
  ry: number
  rot: number
  kind: 'ant' | 'can' | 'pre' | 'mol'
  nameAr: string
  nameEn: string
}

// Exact anatomical 32-tooth FDI arch layout preserved from the owner's LabStage workstation
const FDI_ARCH_LAYOUT: ToothDef[] = [
  // Upper Right (11..18)
  { fdi: '11', x: 172, y: 42, rx: 14, ry: 17, rot: -6, kind: 'ant', nameAr: 'قاطع مركزي علوي أيمن', nameEn: 'Upper Right Central Incisor' },
  { fdi: '12', x: 141, y: 50, rx: 12.5, ry: 15.5, rot: -18, kind: 'ant', nameAr: 'قاطع جانبي علوي أيمن', nameEn: 'Upper Right Lateral Incisor' },
  { fdi: '13', x: 114, y: 69, rx: 13.5, ry: 16.5, rot: -32, kind: 'can', nameAr: 'ناب علوي أيمن', nameEn: 'Upper Right Canine' },
  { fdi: '14', x: 95, y: 98, rx: 15, ry: 15.5, rot: -18, kind: 'pre', nameAr: 'ضاحك أول علوي أيمن', nameEn: 'Upper Right First Premolar' },
  { fdi: '15', x: 83, y: 131, rx: 15.5, ry: 16, rot: -10, kind: 'pre', nameAr: 'ضاحك ثانٍ علوي أيمن', nameEn: 'Upper Right Second Premolar' },
  { fdi: '16', x: 75, y: 169, rx: 19, ry: 18.5, rot: -4, kind: 'mol', nameAr: 'ضرس أول علوي أيمن', nameEn: 'Upper Right First Molar' },
  { fdi: '17', x: 73, y: 209, rx: 18.5, ry: 17.5, rot: 0, kind: 'mol', nameAr: 'ضرس ثانٍ علوي أيمن', nameEn: 'Upper Right Second Molar' },
  { fdi: '18', x: 76, y: 247, rx: 17, ry: 16.5, rot: 4, kind: 'mol', nameAr: 'ضرس العقل العلوي الأيمن', nameEn: 'Upper Right Third Molar' },
  // Upper Left (21..28)
  { fdi: '21', x: 208, y: 42, rx: 14, ry: 17, rot: 6, kind: 'ant', nameAr: 'قاطع مركزي علوي أيسر', nameEn: 'Upper Left Central Incisor' },
  { fdi: '22', x: 239, y: 50, rx: 12.5, ry: 15.5, rot: 18, kind: 'ant', nameAr: 'قاطع جانبي علوي أيسر', nameEn: 'Upper Left Lateral Incisor' },
  { fdi: '23', x: 266, y: 69, rx: 13.5, ry: 16.5, rot: 32, kind: 'can', nameAr: 'ناب علوي أيسر', nameEn: 'Upper Left Canine' },
  { fdi: '24', x: 285, y: 98, rx: 15, ry: 15.5, rot: 18, kind: 'pre', nameAr: 'ضاحك أول علوي أيسر', nameEn: 'Upper Left First Premolar' },
  { fdi: '25', x: 297, y: 131, rx: 15.5, ry: 16, rot: 10, kind: 'pre', nameAr: 'ضاحك ثانٍ علوي أيسر', nameEn: 'Upper Left Second Premolar' },
  { fdi: '26', x: 305, y: 169, rx: 19, ry: 18.5, rot: 4, kind: 'mol', nameAr: 'ضرس أول علوي أيسر', nameEn: 'Upper Left First Molar' },
  { fdi: '27', x: 307, y: 209, rx: 18.5, ry: 17.5, rot: 0, kind: 'mol', nameAr: 'ضرس ثانٍ علوي أيسر', nameEn: 'Upper Left Second Molar' },
  { fdi: '28', x: 304, y: 247, rx: 17, ry: 16.5, rot: -4, kind: 'mol', nameAr: 'ضرس العقل العلوي الأيسر', nameEn: 'Upper Left Third Molar' },
  // Lower Right (48..41)
  { fdi: '48', x: 79, y: 294, rx: 17, ry: 16.5, rot: -5, kind: 'mol', nameAr: 'ضرس العقل السفلي الأيمن', nameEn: 'Lower Right Third Molar' },
  { fdi: '47', x: 77, y: 332, rx: 18.5, ry: 17.5, rot: 0, kind: 'mol', nameAr: 'ضرس ثانٍ سفلي أيمن', nameEn: 'Lower Right Second Molar' },
  { fdi: '46', x: 82, y: 372, rx: 19, ry: 18.5, rot: 6, kind: 'mol', nameAr: 'ضرس أول سفلي أيمن', nameEn: 'Lower Right First Molar' },
  { fdi: '45', x: 93, y: 409, rx: 15, ry: 15, rot: 14, kind: 'pre', nameAr: 'ضاحك ثانٍ سفلي أيمن', nameEn: 'Lower Right Second Premolar' },
  { fdi: '44', x: 110, y: 439, rx: 14.5, ry: 14.5, rot: 24, kind: 'pre', nameAr: 'ضاحك أول سفلي أيمن', nameEn: 'Lower Right First Premolar' },
  { fdi: '43', x: 131, y: 463, rx: 12.5, ry: 15, rot: 32, kind: 'can', nameAr: 'ناب سفلي أيمن', nameEn: 'Lower Right Canine' },
  { fdi: '42', x: 154, y: 477, rx: 11, ry: 14, rot: 16, kind: 'ant', nameAr: 'قاطع جانبي سفلي أيمن', nameEn: 'Lower Right Lateral Incisor' },
  { fdi: '41', x: 178, y: 483, rx: 10.5, ry: 13.5, rot: 5, kind: 'ant', nameAr: 'قاطع مركزي سفلي أيمن', nameEn: 'Lower Right Central Incisor' },
  // Lower Left (31..38)
  { fdi: '31', x: 202, y: 483, rx: 10.5, ry: 13.5, rot: -5, kind: 'ant', nameAr: 'قاطع مركزي سفلي أيسر', nameEn: 'Lower Left Central Incisor' },
  { fdi: '32', x: 226, y: 477, rx: 11, ry: 14, rot: -16, kind: 'ant', nameAr: 'قاطع جانبي سفلي أيسر', nameEn: 'Lower Left Lateral Incisor' },
  { fdi: '33', x: 249, y: 463, rx: 12.5, ry: 15, rot: -32, kind: 'can', nameAr: 'ناب سفلي أيسر', nameEn: 'Lower Left Canine' },
  { fdi: '34', x: 270, y: 439, rx: 14.5, ry: 14.5, rot: -24, kind: 'pre', nameAr: 'ضاحك أول سفلي أيسر', nameEn: 'Lower Left First Premolar' },
  { fdi: '35', x: 287, y: 409, rx: 15, ry: 15, rot: -14, kind: 'pre', nameAr: 'ضاحك ثانٍ سفلي أيسر', nameEn: 'Lower Left Second Premolar' },
  { fdi: '36', x: 298, y: 372, rx: 19, ry: 18.5, rot: -6, kind: 'mol', nameAr: 'ضرس أول سفلي أيسر', nameEn: 'Lower Left First Molar' },
  { fdi: '37', x: 303, y: 332, rx: 18.5, ry: 17.5, rot: 0, kind: 'mol', nameAr: 'ضرس ثانٍ سفلي أيسر', nameEn: 'Lower Left Second Molar' },
  { fdi: '38', x: 301, y: 294, rx: 17, ry: 16.5, rot: 5, kind: 'mol', nameAr: 'ضرس العقل السفلي الأيسر', nameEn: 'Lower Left Third Molar' },
]

interface FdiOdontogramProps {
  lang: Lang
  selected: string[]
  onToggle: (fdi: string) => void
  onSelectPreset: (teeth: string[]) => void
  labels: {
    hint: string
    quickCentrals: string
    quickUpperAnt: string
    quickLowerAnt: string
    quickClear: string
  }
}

export function FdiOdontogram({
  lang,
  selected,
  onToggle,
  onSelectPreset,
  labels,
}: FdiOdontogramProps) {
  const [hoveredTooth, setHoveredTooth] = useState<ToothDef | null>(null)
  const selectedSet = new Set(selected)
  const sorted = [...selected].sort((a, b) => Number(a) - Number(b))

  const handleKeyDown = (e: KeyboardEvent<SVGGElement>, fdi: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onToggle(fdi)
    }
  }

  return (
    <div
      className="rounded-2xl border p-4 transition-colors"
      style={{
        backgroundColor: 'var(--bg-surface-2)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span style={{ color: 'var(--ink-muted)' }}>{labels.hint}</span>
        <bdi
          dir="ltr"
          className="font-num rounded-full px-2.5 py-0.5 text-xs font-semibold transition-all"
          style={{
            backgroundColor: sorted.length ? 'var(--bg-teal-tint-strong)' : 'var(--bg-surface-subtle)',
            color: sorted.length ? 'var(--brand-teal-ink)' : 'var(--ink-subtle)',
          }}
        >
          {sorted.length ? sorted.join(', ') : '—'}
        </bdi>
      </div>

      {/* Live Anatomical Hover Readout */}
      <div className="mb-1 flex h-6 items-center justify-center">
        {hoveredTooth ? (
          <span
            className="inline-flex items-center gap-2 rounded-full px-3 py-0.5 text-[11px] font-semibold transition-all"
            style={{ backgroundColor: 'var(--tooltip-bg)', color: 'var(--tooltip-fg)' }}
          >
            <bdi dir="ltr" className="font-mono-code text-[#76ABAE]">
              #{hoveredTooth.fdi}
            </bdi>
            <span>{lang === 'ar' ? hoveredTooth.nameAr : hoveredTooth.nameEn}</span>
          </span>
        ) : (
          <span className="text-[11px]" style={{ color: 'var(--ink-subtle)' }}>
            {lang === 'ar' ? 'مرّر الماوس على أي سن لمعرفة اسمه التشريحي' : 'Hover any tooth to inspect FDI anatomy'}
          </span>
        )}
      </div>

      <svg
        viewBox="0 0 380 515"
        role="group"
        aria-label="FDI 32-Tooth Odontogram"
        className="mx-auto block max-h-[385px] w-full"
      >
        <defs>
          <radialGradient id="archAmbient" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#76ABAE" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#76ABAE" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx="190" cy="262" rx="145" ry="228" fill="url(#archAmbient)" />
        <ellipse
          cx="190"
          cy="262"
          rx="116"
          ry="216"
          fill="none"
          stroke="var(--brand-teal)"
          strokeOpacity="0.2"
          strokeWidth="1.4"
          strokeDasharray="4 4"
        />
        <line
          x1="46"
          y1="270"
          x2="334"
          y2="270"
          stroke="var(--border-strong)"
          strokeOpacity="0.45"
          strokeDasharray="3 4"
        />
        <line
          x1="190"
          y1="20"
          x2="190"
          y2="500"
          stroke="var(--border-strong)"
          strokeOpacity="0.35"
          strokeDasharray="3 4"
        />

        {FDI_ARCH_LAYOUT.map((tooth) => {
          const isSelected = selectedSet.has(tooth.fdi)
          return (
            <g
              key={tooth.fdi}
              role="button"
              tabIndex={0}
              aria-pressed={isSelected}
              aria-label={`Tooth ${tooth.fdi}`}
              onClick={() => onToggle(tooth.fdi)}
              onMouseEnter={() => setHoveredTooth(tooth)}
              onMouseLeave={() => setHoveredTooth(null)}
              onFocus={() => setHoveredTooth(tooth)}
              onBlur={() => setHoveredTooth(null)}
              onKeyDown={(e) => handleKeyDown(e, tooth.fdi)}
              transform={`translate(${tooth.x} ${tooth.y})`}
              className={`tooth-node ${isSelected ? 'is-selected' : ''}`}
            >
              <g className="tooth-inner">
                <g transform={`rotate(${tooth.rot})`}>
                  <rect
                    x={-tooth.rx}
                    y={-tooth.ry}
                    width={tooth.rx * 2}
                    height={tooth.ry * 2}
                    rx={tooth.kind === 'mol' ? 9 : 8}
                    ry={tooth.kind === 'mol' ? 9 : 10}
                    className="tooth-shape"
                  />
                  {tooth.kind === 'mol' && (
                    <>
                      <line
                        x1={-tooth.rx * 0.55}
                        y1={0}
                        x2={tooth.rx * 0.55}
                        y2={0}
                        className="tooth-groove"
                      />
                      <line
                        x1={0}
                        y1={-tooth.ry * 0.55}
                        x2={0}
                        y2={tooth.ry * 0.55}
                        className="tooth-groove"
                      />
                    </>
                  )}
                  {tooth.kind === 'pre' && (
                    <line
                      x1={-tooth.rx * 0.5}
                      y1={0}
                      x2={tooth.rx * 0.5}
                      y2={0}
                      className="tooth-groove"
                    />
                  )}
                </g>
                <text x="0" y="3.8" textAnchor="middle" className="tooth-label">
                  {tooth.fdi}
                </text>
              </g>
            </g>
          )
        })}
      </svg>

      <div className="mt-3 flex flex-wrap justify-center gap-2">
        {[
          { label: labels.quickCentrals, teeth: ['11', '21'] },
          { label: labels.quickUpperAnt, teeth: ['13', '12', '11', '21', '22', '23'] },
          { label: labels.quickLowerAnt, teeth: ['43', '42', '41', '31', '32', '33'] },
        ].map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => onSelectPreset(preset.teeth)}
            className="btn-surface cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold"
          >
            {preset.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onSelectPreset([])}
          className="cursor-pointer rounded-xl border border-transparent px-3 py-1.5 text-xs font-semibold transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--accent-coral)]"
          style={{
            backgroundColor: 'var(--bg-coral-tint)',
            color: 'var(--accent-coral-ink)',
          }}
        >
          {labels.quickClear}
        </button>
      </div>
    </div>
  )
}
