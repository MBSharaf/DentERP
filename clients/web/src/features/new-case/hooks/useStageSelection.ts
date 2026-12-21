import { useState } from 'react'
import { DEFAULT_STAGE_CODES, DESIGN_STAGE_CODE } from '../intake'
import type { LabProductionStageDto } from '../types'

/** Ticked production stages. Every lab stage is ticked the first time the list arrives; a mockup runs design only. */
export function useStageSelection(loadedStages: LabProductionStageDto[] | null, labStages: LabProductionStageDto[], isMockup: boolean) {
  const [selectedCodes, setSelectedCodes] = useState<string[]>(DEFAULT_STAGE_CODES)
  const [initialized, setInitialized] = useState(false)

  if (!initialized && loadedStages) {
    setSelectedCodes(loadedStages.map((s) => s.code))
    setInitialized(true)
  }

  const isActive = (code: string) => (isMockup ? code === DESIGN_STAGE_CODE : selectedCodes.includes(code))

  const toggle = (code: string) => {
    if (isMockup && code !== DESIGN_STAGE_CODE) return
    setSelectedCodes((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]))
  }

  const add = (code: string) => setSelectedCodes((prev) => (prev.includes(code) ? prev : [...prev, code]))
  const remove = (code: string) => setSelectedCodes((prev) => prev.filter((c) => c !== code))

  /** Ticked codes in board order; never empty, since a case needs at least the design stage. */
  const orderedCodes = (): string[] => {
    if (isMockup) return [DESIGN_STAGE_CODE]
    const ordered = labStages.filter((s) => selectedCodes.includes(s.code)).map((s) => s.code)
    return ordered.length > 0 ? ordered : [DESIGN_STAGE_CODE]
  }

  return { isActive, toggle, add, remove, orderedCodes }
}
