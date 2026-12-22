import { useState } from 'react'
import { buildCaseLines, chartFromLines, mainLine, type CaseDefaults, type CaseLine, type SavedLine } from '../odontogram/caseLines'
import { isVita3dMasterShade } from '../../api/enums'

const DEFAULT_SHADE = 'A2'

/** A saved case's restorations as an editable chart, and the lines to send back when something changed. */
export function useRestorationsEdit(items: SavedLine[], fallbackServiceId: string) {
  const main = mainLine(items)
  const [defaults, setDefaults] = useState<CaseDefaults>({ serviceId: main?.labServiceId ?? '', shade: main?.shade || DEFAULT_SHADE })
  const [chart, setChart] = useState(() => chartFromLines(items, defaults))
  const [shadeSystem, setShadeSystem] = useState<'classical' | '3d-master'>(() => (isVita3dMasterShade(defaults.shade) ? '3d-master' : 'classical'))

  const key = JSON.stringify([chart, defaults])
  const [savedKey] = useState(key)
  const resolved = { ...defaults, serviceId: defaults.serviceId || fallbackServiceId }
  const lines: CaseLine[] = buildCaseLines(chart, resolved, items)

  return {
    chart,
    setChart,
    defaults: resolved,
    shadeSystem,
    setServiceId: (serviceId: string) => setDefaults((prev) => ({ ...prev, serviceId })),
    setShade: (next: { shadeSystem: 'classical' | '3d-master'; shade: string }) => {
      setShadeSystem(next.shadeSystem)
      setDefaults((prev) => ({ ...prev, shade: next.shade }))
    },
    isEmpty: lines.length === 0,
    /** Null when nothing changed, so fixing a name or a date never touches the restorations. */
    changedLines: key === savedKey ? null : lines,
  }
}
