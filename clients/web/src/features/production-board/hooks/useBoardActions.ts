import { useMutation, useQueryClient } from '@tanstack/react-query'
import { authedJson } from '../../../api/client'
import { CaseStatus, StageStatus, pickLang } from '../../../api/enums'
import type { Lang } from '../../../i18n/translations'
import { caseColumnCode, movedCase, type BoardCase, type BoardTechnician, type StageColumn } from '../board'
import { BOARD_QUERY_KEY } from './useBoardData'

type BoardPage = { items: BoardCase[]; totalCount?: number }

const errorText = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback)
const REFRESH_KEYS = ['cases', 'technicians', 'dashboard-executive', 'dashboard-live-techs', 'dashboard-live-cases']

/**
 * Moves, assignments, stage completion and deletion from the board. Moves and assignments show
 * on the card at once and are rolled back if the server refuses them.
 */
export function useBoardActions(lang: Lang, notify: (message: string) => void, stageColumns: StageColumn[], technicians: BoardTechnician[]) {
  const queryClient = useQueryClient()
  const refresh = () => REFRESH_KEYS.forEach((key) => void queryClient.invalidateQueries({ queryKey: [key] }))

  /** Applies a change to one card in the cached board and returns the previous page for rollback. */
  const patchCard = async (caseId: string, change: (c: BoardCase) => BoardCase) => {
    await queryClient.cancelQueries({ queryKey: BOARD_QUERY_KEY })
    const prev = queryClient.getQueryData<BoardPage>(BOARD_QUERY_KEY)
    if (prev) queryClient.setQueryData<BoardPage>(BOARD_QUERY_KEY, { ...prev, items: prev.items.map((c) => (c.id === caseId ? change(c) : c)) })
    return { prev }
  }
  const rollback = (ctx: { prev?: BoardPage } | undefined) => {
    if (ctx?.prev) queryClient.setQueryData(BOARD_QUERY_KEY, ctx.prev)
  }

  const move = useMutation({
    mutationFn: ({ caseId, column }: { caseId: string; column: StageColumn }) =>
      authedJson(`/api/v1/cases/${caseId}/move-stage`, { method: 'PATCH', body: JSON.stringify({ targetStage: column.stage, targetStageCode: column.code }) }),
    onMutate: ({ caseId, column }) => patchCard(caseId, (c) => movedCase(c, column)),
    onSuccess: (_, { column }) =>
      notify(pickLang(lang, `تم نقل الحالة إلى مرحلة «${column.ar}» وحفظها بنجاح ✓`, `Moved case to ${column.en} ✓`)),
    onError: (err, _vars, ctx) => {
      rollback(ctx)
      notify(errorText(err, pickLang(lang, 'ما قدرناش ننقل الحالة.', 'Move failed')))
    },
    onSettled: refresh,
  })

  const technicianName = (id: string | null) => technicians.find((t) => t.id === id)?.fullName ?? null

  const assign = useMutation({
    mutationFn: ({ caseId, stageId, technicianId }: { caseId: string; stageId: string; technicianId: string | null }) =>
      authedJson(`/api/v1/cases/${caseId}/stages/${stageId}/assign`, { method: 'PATCH', body: JSON.stringify({ technicianId }) }),
    onMutate: ({ caseId, technicianId }) =>
      patchCard(caseId, (c) => ({ ...c, assignedTechnicianId: technicianId, assignedTechnicianName: technicianName(technicianId) })),
    onSuccess: (_, { technicianId }) => {
      const name = technicianName(technicianId)
      notify(pickLang(lang, `تم تعيين الحالة بنجاح للفني: ${name ?? 'قائمة الانتظار'} ✓`, `Assigned case to ${name ?? 'Unassigned'} ✓`))
    },
    onError: (err, _vars, ctx) => {
      rollback(ctx)
      notify(errorText(err, pickLang(lang, 'ما قدرناش نعيّن الحالة.', 'Assignment failed')))
    },
    onSettled: refresh,
  })

  /** Sends the case to a technician, or back to the queue; nothing happens when it is already there. */
  const assignTo = (c: BoardCase, technicianId: string | null) => {
    if (!c.currentStageId || technicianId === (c.assignedTechnicianId ?? null)) return
    assign.mutate({ caseId: c.id, stageId: c.currentStageId, technicianId })
  }

  const complete = useMutation({
    mutationFn: (c: BoardCase) =>
      c.status === CaseStatus.ReadyForDelivery
        ? authedJson(`/api/v1/cases/${c.id}/delivery`, { method: 'PATCH', body: JSON.stringify({ note: 'Delivered from Kanban' }) })
        : authedJson(`/api/v1/cases/${c.id}/stages/${c.currentStageId}`, { method: 'PATCH', body: JSON.stringify({ status: StageStatus.Completed }) }),
    onSuccess: (_, c) => {
      refresh()
      notify(
        c.status === CaseStatus.ReadyForDelivery
          ? pickLang(lang, `تم تسليم الحالة ${c.caseNumber} ✓`, `Case ${c.caseNumber} delivered ✓`)
          : pickLang(lang, 'تم تسجيل إنهاء المرحلة بنجاح ✓', 'Stage marked completed ✓'),
      )
    },
    onError: (err) => notify(errorText(err, pickLang(lang, 'ما قدرناش نسجل الخطوة دي.', 'Action failed'))),
  })

  const remove = useMutation({
    mutationFn: (c: BoardCase) => authedJson(`/api/v1/cases/${c.id}`, { method: 'DELETE' }),
    onSuccess: (_, c) => {
      refresh()
      notify(pickLang(lang, `تم حذف الحالة ${c.caseNumber} بنجاح ✓`, `Case ${c.caseNumber} deleted ✓`))
    },
    onError: (err) => notify(errorText(err, pickLang(lang, 'ما قدرناش نحذف الحالة.', 'Delete failed'))),
  })

  const moveTo = (c: BoardCase, code: string) => {
    const column = stageColumns.find((col) => col.code === code)
    // Dropping a card back on its own column changes nothing.
    if (column && column.code !== caseColumnCode(c)) move.mutate({ caseId: c.id, column })
  }

  return { move, moveTo, assign, assignTo, complete, remove }
}
