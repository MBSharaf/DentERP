import type { KeyboardEvent } from 'react'

interface ToothDef {
  fdi: string
  x: number
  y: number
  rx: number
  ry: number
  rot: number
  kind: 'ant' | 'can' | 'pre' | 'mol'
}

// Exact anatomical 32-tooth FDI arch layout preserved from the owner's LabStage workstation
const FDI_ARCH_LAYOUT: ToothDef[] = [
  // Upper Right (11..18)
  { fdi: '11', x: 172, y: 42, rx: 14, ry: 17, rot: -6, kind: 'ant' },
  { fdi: '12', x: 141, y: 50, rx: 12.5, ry: 15.5, rot: -18, kind: 'ant' },
  { fdi: '13', x: 114, y: 69, rx: 13.5, ry: 16.5, rot: -32, kind: 'can' },
  { fdi: '14', x: 95, y: 98, rx: 15, ry: 15.5, rot: -18, kind: 'pre' },
  { fdi: '15', x: 83, y: 131, rx: 15.5, ry: 16, rot: -10, kind: 'pre' },
  { fdi: '16', x: 75, y: 169, rx: 19, ry: 18.5, rot: -4, kind: 'mol' },
  { fdi: '17', x: 73, y: 209, rx: 18.5, ry: 17.5, rot: 0, kind: 'mol' },
  { fdi: '18', x: 76, y: 247, rx: 17, ry: 16.5, rot: 4, kind: 'mol' },
  // Upper Left (21..28)
  { fdi: '21', x: 208, y: 42, rx: 14, ry: 17, rot: 6, kind: 'ant' },
  { fdi: '22', x: 239, y: 50, rx: 12.5, ry: 15.5, rot: 18, kind: 'ant' },
  { fdi: '23', x: 266, y: 69, rx: 13.5, ry: 16.5, rot: 32, kind: 'can' },
  { fdi: '24', x: 285, y: 98, rx: 15, ry: 15.5, rot: 18, kind: 'pre' },
  { fdi: '25', x: 297, y: 131, rx: 15.5, ry: 16, rot: 10, kind: 'pre' },
  { fdi: '26', x: 305, y: 169, rx: 19, ry: 18.5, rot: 4, kind: 'mol' },
  { fdi: '27', x: 307, y: 209, rx: 18.5, ry: 17.5, rot: 0, kind: 'mol' },
  { fdi: '28', x: 304, y: 247, rx: 17, ry: 16.5, rot: -4, kind: 'mol' },
  // Lower Right (48..41)
  { fdi: '48', x: 79, y: 294, rx: 17, ry: 16.5, rot: -5, kind: 'mol' },
  { fdi: '47', x: 77, y: 332, rx: 18.5, ry: 17.5, rot: 0, kind: 'mol' },
  { fdi: '46', x: 82, y: 372, rx: 19, ry: 18.5, rot: 6, kind: 'mol' },
  { fdi: '45', x: 93, y: 409, rx: 15, ry: 15, rot: 14, kind: 'pre' },
  { fdi: '44', x: 110, y: 439, rx: 14.5, ry: 14.5, rot: 24, kind: 'pre' },
  { fdi: '43', x: 131, y: 463, rx: 12.5, ry: 15, rot: 32, kind: 'can' },
  { fdi: '42', x: 154, y: 477, rx: 11, ry: 14, rot: 16, kind: 'ant' },
  { fdi: '41', x: 178, y: 483, rx: 10.5, ry: 13.5, rot: 5, kind: 'ant' },
  // Lower Left (31..38)
  { fdi: '31', x: 202, y: 483, rx: 10.5, ry: 13.5, rot: -5, kind: 'ant' },
  { fdi: '32', x: 226, y: 477, rx: 11, ry: 14, rot: -16, kind: 'ant' },
  { fdi: '33', x: 249, y: 463, rx: 12.5, ry: 15, rot: -32, kind: 'can' },
  { fdi: '34', x: 270, y: 439, rx: 14.5, ry: 14.5, rot: -24, kind: 'pre' },
  { fdi: '35', x: 287, y: 409, rx: 15, ry: 15, rot: -14, kind: 'pre' },
  { fdi: '36', x: 298, y: 372, rx: 19, ry: 18.5, rot: -6, kind: 'mol' },
  { fdi: '37', x: 303, y: 332, rx: 18.5, ry: 17.5, rot: 0, kind: 'mol' },
  { fdi: '38', x: 301, y: 294, rx: 17, ry: 16.5, rot: 5, kind: 'mol' },
]

interface FdiOdontogramProps {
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
  selected,
  onToggle,
  onSelectPreset,
  labels,
}: FdiOdontogramProps) {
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
      className="rounded-2xl border p-4"
      style={{
        backgroundColor: 'var(--bg-surface-subtle)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span style={{ color: 'var(--ink-muted)' }}>{labels.hint}</span>
        <bdi
          dir="ltr"
          className="font-mono-num rounded-full px-2.5 py-0.5 text-xs font-semibold"
          style={{
            backgroundColor: sorted.length ? 'var(--bg-teal-tint)' : 'var(--bg-surface-1)',
            color: sorted.length ? 'var(--brand-teal-ink)' : 'var(--ink-subtle)',
          }}
        >
          {sorted.length ? sorted.join(', ') : '—'}
        </bdi>
      </div>

      <svg
        viewBox="0 0 380 515"
        role="group"
        aria-label="FDI 32-Tooth Odontogram"
        className="mx-auto block max-h-[380px] w-full"
      >
        {/* Subtle anatomical arch guide */}
        <ellipse
          cx="190"
          cy="262"
          rx="116"
          ry="216"
          fill="none"
          stroke="var(--brand-teal)"
          strokeOpacity="0.16"
          strokeWidth="1.5"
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
              onKeyDown={(e) => handleKeyDown(e, tooth.fdi)}
              transform={`translate(${tooth.x} ${tooth.y})`}
              className={`tooth-node ${isSelected ? 'is-selected' : ''}`}
            >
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
          )
        })}
      </svg>

      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={() => onSelectPreset(['11', '21'])}
          className="cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-medium transition hover:border-[var(--brand-teal)]"
          style={{
            backgroundColor: 'var(--bg-surface-1)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-primary)',
          }}
        >
          {labels.quickCentrals}
        </button>
        <button
          type="button"
          onClick={() => onSelectPreset(['13', '12', '11', '21', '22', '23'])}
          className="cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-medium transition hover:border-[var(--brand-teal)]"
          style={{
            backgroundColor: 'var(--bg-surface-1)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-primary)',
          }}
        >
          {labels.quickUpperAnt}
        </button>
        <button
          type="button"
          onClick={() => onSelectPreset(['43', '42', '41', '31', '32', '33'])}
          className="cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-medium transition hover:border-[var(--brand-teal)]"
          style={{
            backgroundColor: 'var(--bg-surface-1)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-primary)',
          }}
        >
          {labels.quickLowerAnt}
        </button>
        <button
          type="button"
          onClick={() => onSelectPreset([])}
          className="cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-medium transition hover:border-[var(--accent-coral)]"
          style={{
            backgroundColor: 'var(--bg-coral-tint)',
            borderColor: 'transparent',
            color: 'var(--accent-coral-ink)',
          }}
        >
          {labels.quickClear}
        </button>
      </div>
    </div>
  )
}
