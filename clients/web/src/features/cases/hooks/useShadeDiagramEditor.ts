import { useMutation } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { authedJson } from '../../../api/client'
import type { Lang } from '../../../i18n/translations'
import type { CaseDetailDto } from '../types'
import { useInvalidateCaseData } from './useInvalidateCaseData'

/** Editing the technical notes and the central-incisor shade sketch of one case. */
export function useShadeDiagramEditor(detail: CaseDetailDto, lang: Lang, onNotify: (message: string) => void) {
  const invalidate = useInvalidateCaseData()
  const [isEditing, setIsEditing] = useState(false)
  const [notes, setNotes] = useState('')
  const [image, setImage] = useState<string | null>(null)
  const [pinsJson, setPinsJson] = useState('')

  const startEditing = () => {
    setNotes(detail.notes ?? '')
    setImage(detail.shadeDiagramImageBase64 ?? null)
    setPinsJson(detail.shadeDiagramNotesJson ?? '')
    setIsEditing(true)
  }

  // Stable, because the sketch canvas calls it from its own effect.
  const handleSketchChange = useCallback((nextImage: string | null, nextPinsJson: string) => {
    setImage(nextImage)
    setPinsJson(nextPinsJson)
  }, [])

  const save = useMutation({
    mutationFn: () =>
      authedJson<CaseDetailDto>(`/api/v1/cases/${detail.id}/shade-diagram`, {
        method: 'PATCH',
        body: JSON.stringify({ shadeDiagramImageBase64: image, shadeDiagramNotesJson: pinsJson || null, notes }),
      }),
    onSuccess: () => {
      invalidate()
      setIsEditing(false)
      onNotify(lang === 'ar' ? 'تم حفظ مخطط السنة السنترال والملاحظات في السيرفر ✓' : 'Shade diagram & notes saved ✓')
    },
    onError: (err) => onNotify(err instanceof Error ? err.message : 'Save error'),
  })

  return { isEditing, startEditing, cancel: () => setIsEditing(false), notes, setNotes, handleSketchChange, save }
}
