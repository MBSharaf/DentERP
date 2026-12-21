import { pickLang } from '../../api/enums'
import type { Lang } from '../../i18n/translations'

export interface OdontogramSummary {
  modeLabel: string
  suspendedTeeth: string[]
}

interface SavedOdontogram {
  connectionMode?: string
  bridgeSubType?: string
  suspendedTeeth?: string[]
}

function connectionLabel(saved: SavedOdontogram, lang: Lang): string {
  if (saved.connectionMode === 'bridge') {
    return saved.bridgeSubType === 'cantilever'
      ? pickLang(lang, 'جسر كانتليفر', 'Cantilever Bridge', 'Bridge Cantilever')
      : pickLang(lang, 'جسر بونتيك', 'Pontic Bridge', 'Bridge Pontic')
  }
  if (saved.connectionMode === 'connected') return pickLang(lang, 'متصل (Splinted)', 'Connected (Splinted)', 'Solidarisé')
  return pickLang(lang, 'منفصل', 'Separate', 'Séparé')
}

/** One line about how an item's teeth are joined, read from the saved odontogram; null when there is none. */
export function summarizeOdontogram(json: string | null | undefined, lang: Lang): OdontogramSummary | null {
  if (!json) return null
  try {
    const saved = JSON.parse(json) as SavedOdontogram
    return { modeLabel: connectionLabel(saved, lang), suspendedTeeth: saved.suspendedTeeth ?? [] }
  } catch {
    return null
  }
}
