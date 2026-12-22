import { useState } from 'react'
import { applyJob, EMPTY_CHART, removeTeeth, teethBetween, toggleConnector, type ChartState, type ToothJob } from './chart'
import { IMPLANT_ROLES, ROLE_META } from './roles'

const FIRST_JOB: ToothJob = { role: 'anatomic_crown' }

/** Drops the settings a tooth type does not have, e.g. a shade on an antagonist. */
export function cleanJob(job: ToothJob): ToothJob {
  if (!ROLE_META[job.role].billed) return { role: job.role }
  return {
    role: job.role,
    ...(job.serviceId ? { serviceId: job.serviceId } : {}),
    ...(job.shade ? { shade: job.shade } : {}),
    ...(job.implant && IMPLANT_ROLES.includes(job.role) ? { implant: true } : {}),
  }
}

const isSameJob = (a: ToothJob | undefined, b: ToothJob) =>
  a?.role === b.role && a.serviceId === b.serviceId && a.shade === b.shade && Boolean(a.implant) === Boolean(b.implant)

export interface PickModifiers {
  /** Ctrl or Cmd: repeat the last settings on this tooth. */
  repeat: boolean
  /** Shift: repeat them on every tooth up to this one. */
  range: boolean
}

/**
 * The chart's steps: a plain click opens the tooth's window; Ctrl, Shift or the repeat mode copy the last
 * settings without opening it.
 */
export function useToothChart(chart: ChartState, onChange: (next: ChartState) => void) {
  const [openTooth, setOpenTooth] = useState<string | null>(null)
  const [lastJob, setLastJob] = useState(FIRST_JOB)
  const [lastTooth, setLastTooth] = useState<string | null>(null)
  const [isRepeating, setIsRepeating] = useState(false)

  const applyLast = (fdis: string[], anchor: string) => {
    onChange(applyJob(chart, fdis, lastJob))
    setLastTooth(anchor)
  }

  const pick = (fdi: string, { repeat, range }: PickModifiers) => {
    if (range && lastTooth) {
      applyLast(teethBetween(lastTooth, fdi).filter((tooth) => tooth !== lastTooth || !chart.teeth[tooth]), fdi)
      return
    }
    if (!repeat && !isRepeating) {
      setOpenTooth(fdi)
      return
    }
    if (isSameJob(chart.teeth[fdi], lastJob)) onChange(removeTeeth(chart, [fdi]))
    else applyLast([fdi], fdi)
  }

  const save = (fdi: string, job: ToothJob, thenRepeat: boolean) => {
    const cleaned = cleanJob(job)
    onChange(applyJob(chart, [fdi], cleaned))
    setLastJob(cleaned)
    setLastTooth(fdi)
    setIsRepeating(thenRepeat)
    setOpenTooth(null)
  }

  const remove = (fdi: string) => {
    onChange(removeTeeth(chart, [fdi]))
    setOpenTooth(null)
  }

  /** Fills a region with the last settings, without touching teeth that are already set. */
  const fill = (fdis: string[]) => {
    const unset = fdis.filter((fdi) => !chart.teeth[fdi])
    if (unset.length > 0) applyLast(unset, unset[unset.length - 1])
  }

  const clear = () => {
    onChange(EMPTY_CHART)
    setIsRepeating(false)
    setLastTooth(null)
  }

  return {
    openTooth,
    closeTooth: () => setOpenTooth(null),
    lastJob,
    isRepeating,
    toggleRepeating: () => setIsRepeating((on) => !on),
    pick,
    save,
    remove,
    fill,
    clear,
    toggleLink: (key: string) => onChange(toggleConnector(chart, key)),
  }
}
