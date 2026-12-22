import { pickLang } from '../../api/enums'
import { summarizeLine, type SavedLine } from '../../components/odontogram/caseLines'
import type { Lang } from '../../i18n/translations'

export interface OdontogramNote {
  text: string
  tone: 'teal' | 'coral'
}

/** Short notes on how an item's teeth are joined, hung and supported; none when it has no saved chart. */
export function odontogramNotes(item: SavedLine, caseItems: SavedLine[], lang: Lang): OdontogramNote[] {
  if (!item.odontogramJson) return []
  const { spans, suspended, implants } = summarizeLine(item, caseItems)

  const joined = spans.map((span): OdontogramNote => {
    const isBridge = span.some((fdi) => suspended.includes(fdi))
    const name = isBridge ? pickLang(lang, 'جسر', 'Bridge', 'Bridge') : pickLang(lang, 'متصل', 'Joined', 'Solidarisé')
    return { text: `${name}: ${span.join('-')}`, tone: 'teal' }
  })
  const list = (teeth: string[], name: string): OdontogramNote[] => (teeth.length > 0 ? [{ text: `${name}: ${teeth.join(', ')}`, tone: 'coral' }] : [])

  return [
    ...(joined.length > 0 ? joined : [{ text: pickLang(lang, 'منفصل', 'Separate', 'Séparé'), tone: 'teal' as const }]),
    ...list(suspended, pickLang(lang, 'معلّق', 'Suspended', 'Suspendu')),
    ...list(implants, pickLang(lang, 'على زرعة', 'On implant', 'Sur implant')),
  ]
}
