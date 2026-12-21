import { createPortal } from 'react-dom'
import { pickLang } from '../../../api/enums'
import type { Lang } from '../../../i18n/translations'
import type { PointerDrag } from '../hooks/useBoardDrag'

const GHOST_LAYER = 10000

/** A copy of the dragged card that follows the finger or the mouse. */
export function DragGhost({ lang, drag }: { lang: Lang; drag: PointerDrag }) {
  const c = drag.caseItem
  return createPortal(
    <div
      aria-hidden="true"
      className="w-60 rounded-2xl border-2 p-3 text-xs"
      style={{
        position: 'fixed',
        left: drag.x,
        top: drag.y,
        transform: 'translate(-50%, -65%) scale(1.03)',
        zIndex: GHOST_LAYER,
        pointerEvents: 'none',
        backgroundColor: 'var(--bg-surface-solid)',
        borderColor: 'var(--brand-teal)',
        boxShadow: '0 22px 44px -10px rgba(14, 20, 26, 0.42)',
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <bdi dir="ltr" className="font-mono-code text-[11px] font-extrabold" style={{ color: 'var(--brand-teal-ink)' }}>
          {c.caseNumber}
        </bdi>
        <span className="rounded-full px-2 py-0.5 text-[9px] font-bold text-white" style={{ backgroundColor: 'var(--accent-coral)' }}>
          {pickLang(lang, 'جاري النقل...', 'Moving...')}
        </span>
      </div>
      <p className="mt-1 truncate font-bold">{c.patientName}</p>
      <p className="truncate text-[10px]" style={{ color: 'var(--ink-muted)' }}>
        {c.primaryServiceAr} ({c.totalUnits}u · {c.primaryShade})
      </p>
    </div>,
    document.body,
  )
}
