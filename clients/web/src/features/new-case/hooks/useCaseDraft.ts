import { useCallback, useState } from 'react'
import { fmtDate } from '../../../api/enums'
import { EMPTY_ODONTOGRAM_STATE, type OdontogramState } from '../../../components/odontogramState'
import type { ShadeSystem } from '../types'

const DEFAULT_TURNAROUND_DAYS = 4
const MS_PER_DAY = 86_400_000
const DEFAULT_SHADE = 'A2'

export interface CaseDraft {
  patientName: string
  dueDate: string
  isUrgent: boolean
  notes: string
  diagramImage: string | null
  diagramNotesJson: string
  /** Bumped after a save so the shade sketch canvas starts blank again. */
  diagramResetKey: number
  serviceId: string
  isMockup: boolean
  odontogram: OdontogramState
  selectedTeeth: string[]
  shadeSystem: ShadeSystem
  shade: string
  impression: number
  deposit: number
  discount: number
  stagedFiles: File[]
  initialTechId: string
}

function initialDraft(): CaseDraft {
  return {
    patientName: '',
    // Calendar days are the lab's (Cairo), not UTC: a case logged after 22:00 UTC belongs to the next day.
    dueDate: fmtDate(new Date(Date.now() + DEFAULT_TURNAROUND_DAYS * MS_PER_DAY).toISOString()),
    isUrgent: false,
    notes: '',
    diagramImage: null,
    diagramNotesJson: '',
    diagramResetKey: 0,
    serviceId: '',
    isMockup: false,
    odontogram: EMPTY_ODONTOGRAM_STATE,
    selectedTeeth: [],
    shadeSystem: 'classical',
    shade: DEFAULT_SHADE,
    impression: 0,
    deposit: 0,
    discount: 0,
    stagedFiles: [],
    initialTechId: '',
  }
}

export type UpdateDraft = (patch: Partial<CaseDraft>) => void

/** The case being typed in. Doctor, service, shade and due date survive a save; the patient's details do not. */
export function useCaseDraft() {
  const [draft, setDraft] = useState(initialDraft)

  const update: UpdateDraft = useCallback((patch) => setDraft((prev) => ({ ...prev, ...patch })), [])

  const clearAfterSave = () =>
    setDraft((prev) => ({
      ...prev,
      patientName: '',
      notes: '',
      diagramImage: null,
      diagramNotesJson: '',
      diagramResetKey: prev.diagramResetKey + 1,
      stagedFiles: [],
      odontogram: EMPTY_ODONTOGRAM_STATE,
      selectedTeeth: [],
      deposit: 0,
      discount: 0,
    }))

  return { draft, update, clearAfterSave }
}
