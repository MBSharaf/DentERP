import {
  ArrowSquareOut,
  Barcode,
  Camera,
  CheckCircle,
  MagnifyingGlass,
  UserCircle,
  WarningCircle,
  X,
} from './icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { authedJson } from '../api/client'
import { CASE_STATUS_META, fmtDate, STAGE_META, StageStatus } from '../api/enums'
import { useAuth } from '../context/useAuth'
import type { Lang } from '../i18n/translations'

interface ScannedCaseDto {
  id: string
  caseNumber: string
  doctorNameAr: string
  clinicName?: string | null
  patientName: string
  dueDateUtc: string
  isUrgent: boolean
  parentCaseId?: string | null
  remakeReason?: string | null
  status: number
  items: { serviceNameAr: string; unitCount: number; shade: string; toothNumbersCsv: string }[]
  stages: {
    id: string
    stage: number
    sortOrder: number
    status: number
    assignedTechnicianId?: string | null
    assignedTechnicianName?: string | null
  }[]
}

interface TechnicianOption {
  id: string
  fullName: string
  specialtyLabel?: string
}

interface QuickScanModalProps {
  lang: Lang
  onOpenCase: (caseId: string) => void
  onClose: () => void
}

declare global {
  interface Window {
    BarcodeDetector?: new (opts?: { formats?: string[] }) => {
      detect: (source: ImageBitmapSource) => Promise<{ rawValue: string }[]>
    }
  }
}

export function QuickScanModal({ lang, onOpenCase, onClose }: QuickScanModalProps) {
  const isAr = lang === 'ar'
  const { user } = useAuth()
  const qc = useQueryClient()
  const inputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)

  const [codeInput, setCodeInput] = useState('')
  const [cameraOn, setCameraOn] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [scannedCase, setScannedCase] = useState<ScannedCaseDto | null>(null)
  const [lookupError, setLookupError] = useState<string | null>(null)
  const [busyLookup, setBusyLookup] = useState(false)
  const [selectedTechId, setSelectedTechId] = useState('')
  const [actionToast, setActionToast] = useState<string | null>(null)

  const canAssign = ['LabOwner', 'LabManager', 'Supervisor'].includes(user?.role ?? '')

  const techsQuery = useQuery({
    queryKey: ['quick-scan-techs'],
    queryFn: () => authedJson<TechnicianOption[]>('/api/v1/lab/staff/technicians'),
    enabled: canAssign,
  })

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const lookupCode = async (raw: string) => {
    const cleaned = raw.trim()
    if (!cleaned) return
    setBusyLookup(true)
    setLookupError(null)
    setActionToast(null)
    try {
      const found = await authedJson<ScannedCaseDto>(`/api/v1/cases/by-number/${encodeURIComponent(cleaned)}`)
      setScannedCase(found)
      setCameraOn(false)
    } catch (err) {
      setScannedCase(null)
      setLookupError(
        err instanceof Error
          ? err.message
          : isAr
            ? 'لم يتم العثور على حالة بهذا الرقم أو الباركود.'
            : 'No case found for this barcode.',
      )
    } finally {
      setBusyLookup(false)
    }
  }

  // The camera loop only reports a code; reading the latest handlers here keeps it out of the effect's dependencies.
  const onCodeDetected = useEffectEvent((val: string) => {
    setCodeInput(val)
    void lookupCode(val)
  })

  // Camera live barcode/QR detection via native browser BarcodeDetector API
  useEffect(() => {
    if (!cameraOn) return
    let stopped = false
    let stream: MediaStream | null = null
    let timer = 0

    async function startCam() {
      setCameraError(null)
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          isAr
            ? 'المتصفح لا يدعم تشغيل الكاميرا هنا (يلزم اتصال HTTPS أو localhost). استخدم جهاز الـ Scanner أو اكتب رقم الحالة.'
            : 'Camera requires HTTPS or localhost. Use a USB scanner or type the case number.',
        )
        setCameraOn(false)
        return
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        })
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play()
        }

        if (!window.BarcodeDetector) {
          setCameraError(
            isAr
              ? 'الكاميرا تعمل ولكن هذا المتصفح لا يدعم القراءة التلقائية للباركود (BarcodeDetector). استخدم Chrome على أندرويد أو جهاز Scanner USB أو اكتب الرقم أدناه.'
              : 'Camera active, but BarcodeDetector API is unsupported on this browser. Use USB scanner or type code below.',
          )
          return
        }

        const detector = new window.BarcodeDetector({
          formats: ['qr_code', 'code_128', 'code_39', 'ean_13'],
        })

        const scanFrame = async () => {
          if (stopped || !videoRef.current || videoRef.current.readyState < 2) {
            if (!stopped) timer = window.setTimeout(scanFrame, 350)
            return
          }
          try {
            const results = await detector.detect(videoRef.current)
            if (results.length > 0 && results[0].rawValue) {
              const val = results[0].rawValue
              onCodeDetected(val)
              return
            }
          } catch {
            /* ignore transient frame error */
          }
          if (!stopped) timer = window.setTimeout(scanFrame, 350)
        }
        timer = window.setTimeout(scanFrame, 400)
      } catch {
        setCameraError(
          isAr ? 'تعذر فتح الكاميرا — تأكد من منح إذن الكاميرا للموقع.' : 'Could not access camera — check permission.',
        )
        setCameraOn(false)
      }
    }

    void startCam()
    return () => {
      stopped = true
      window.clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [cameraOn, isAr])

  const activeStage =
    scannedCase?.stages
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .find((s) => s.status !== StageStatus.Completed && s.status !== StageStatus.Skipped) ??
    scannedCase?.stages[scannedCase.stages.length - 1]

  const completeStageMutation = useMutation({
    mutationFn: async () => {
      if (!scannedCase || !activeStage) return
      return authedJson<ScannedCaseDto>(`/api/v1/cases/${scannedCase.id}/stages/${activeStage.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: StageStatus.Completed,
          assignedTechnicianId: activeStage.assignedTechnicianId ?? user?.userId ?? null,
          notes: 'تم الإنهاء عبر المسح السريع (Quick Scan)',
        }),
      })
    },
    onSuccess: (updated) => {
      if (updated) setScannedCase(updated)
      setActionToast(isAr ? 'تم إنهاء المرحلة والانتقال للتالية بنجاح ✓' : 'Stage marked completed ✓')
      void qc.invalidateQueries({ queryKey: ['cases'] })
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] })
    },
  })

  const assignTechMutation = useMutation({
    mutationFn: async () => {
      if (!scannedCase || !activeStage || !selectedTechId) return
      return authedJson<ScannedCaseDto>(`/api/v1/cases/${scannedCase.id}/stages/${activeStage.id}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({ technicianUserId: selectedTechId }),
      })
    },
    onSuccess: (updated) => {
      if (updated) setScannedCase(updated)
      setSelectedTechId('')
      setActionToast(isAr ? 'تم تعيين الفني على المرحلة بنجاح ✓' : 'Technician assigned ✓')
      void qc.invalidateQueries({ queryKey: ['cases'] })
    },
  })

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-5 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bento-card flex w-full max-w-xl flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-3.5"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-2.5">
            <Barcode size={22} style={{ color: 'var(--brand-teal-ink)' }} />
            <div>
              <h3 className="text-sm font-extrabold">
                {isAr ? 'المسح السريع لباركود علبة الحالة (Quick Scan)' : 'Quick Case Barcode / QR Scan'}
              </h3>
              <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                {isAr
                  ? 'امسح بجهاز الـ USB Scanner أو بكاميرا الموبايل لفتح الحالة وإنهاء المرحلة في ثانية'
                  : 'Scan with USB handheld scanner or mobile camera'}
              </p>
            </div>
          </div>
          <button aria-label="إغلاق · Close"
            type="button"
            onClick={onClose}
            className="btn-surface flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl"
          >
            <X size={15} />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Scanner / Manual input bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void lookupCode(codeInput)
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <div className="relative min-w-[200px] flex-1">
              <MagnifyingGlass
                size={16}
                className="pointer-events-none absolute top-1/2 start-3 -translate-y-1/2"
                style={{ color: 'var(--ink-muted)' }}
              />
              <input
                ref={inputRef}
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                dir="ltr"
                placeholder="NL-2026-00001 / Scan USB Barcode..."
                className="w-full rounded-xl border py-2.5 pe-3 ps-9 font-mono-code text-xs font-bold focus:border-[var(--brand-teal)]"
                style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-surface-subtle)' }}
              />
            </div>
            <button
              type="submit"
              disabled={busyLookup}
              className="btn-primary cursor-pointer rounded-xl px-4 py-2.5 text-xs font-bold disabled:opacity-50"
            >
              {busyLookup ? (isAr ? 'جاري البحث...' : 'Finding...') : isAr ? 'بحث' : 'Lookup'}
            </button>
            <button
              type="button"
              onClick={() => setCameraOn((c) => !c)}
              className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-bold"
            >
              <Camera size={16} style={{ color: 'var(--brand-teal-ink)' }} />
              {cameraOn ? (isAr ? 'إغلاق الكاميرا' : 'Stop Camera') : isAr ? 'كاميرا الموبايل' : 'Camera'}
            </button>
          </form>

          {cameraOn && (
            <div className="relative overflow-hidden rounded-2xl border bg-black" style={{ borderColor: 'var(--border-hairline)' }}>
              <video ref={videoRef} playsInline muted className="h-56 w-full object-cover" />
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="h-32 w-56 rounded-xl border-2 border-[#76ABAE] shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
              </div>
              <div className="absolute bottom-2 inset-x-0 text-center text-[11px] font-bold text-white drop-shadow">
                {isAr ? 'وجّه الكاميرا نحو باركود أو QR علبة الحالة' : 'Point camera at case box barcode / QR'}
              </div>
            </div>
          )}

          {cameraError && (
            <div className="rounded-xl bg-warning-tint px-3.5 py-2.5 text-xs font-semibold text-warning">
              {cameraError}
            </div>
          )}

          {lookupError && (
            <div className="flex items-center gap-2 rounded-xl bg-danger-tint px-3.5 py-2.5 text-xs font-bold text-danger">
              <WarningCircle size={16} />
              {lookupError}
            </div>
          )}

          {actionToast && (
            <div className="flex items-center gap-2 rounded-xl bg-success-tint px-3.5 py-2.5 text-xs font-bold text-success">
              <CheckCircle size={16} />
              {actionToast}
            </div>
          )}

          {/* Scanned Case Quick Action Card */}
          {scannedCase && (
            <div
              className="space-y-3 rounded-2xl border p-4"
              style={{ borderColor: 'var(--brand-teal)', background: 'var(--bg-surface-subtle)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <bdi dir="ltr" className="font-mono-code text-base font-black" style={{ color: 'var(--brand-teal-ink)' }}>
                    {scannedCase.caseNumber}
                  </bdi>
                  {(scannedCase.parentCaseId || scannedCase.status === 6) && (
                    <span className="rounded-md bg-danger px-2 py-0.5 text-[10px] font-black text-white">REMAKE</span>
                  )}
                  <span className="rounded-lg bg-slate-500/15 px-2 py-0.5 text-[11px] font-bold">
                    {CASE_STATUS_META[scannedCase.status]?.[lang] ?? scannedCase.status}
                  </span>
                </div>
                <span className="text-[11px] font-semibold" style={{ color: 'var(--ink-muted)' }}>
                  {isAr ? 'التسليم:' : 'Due:'} {fmtDate(scannedCase.dueDateUtc)}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-1.5 text-xs sm:grid-cols-2">
                <div>
                  <span style={{ color: 'var(--ink-muted)' }}>{isAr ? 'المريض:' : 'Patient:'}</span>{' '}
                  <strong>{scannedCase.patientName}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--ink-muted)' }}>{isAr ? 'الدكتور:' : 'Doctor:'}</span>{' '}
                  <strong>{scannedCase.doctorNameAr}</strong>
                  {scannedCase.clinicName ? ` (${scannedCase.clinicName})` : ''}
                </div>
                <div className="sm:col-span-2">
                  <span style={{ color: 'var(--ink-muted)' }}>{isAr ? 'التركيبات:' : 'Restorations:'}</span>{' '}
                  <strong>
                    {scannedCase.items.map((i) => `${i.serviceNameAr} (${i.unitCount} · ${i.shade})`).join(' + ')}
                  </strong>
                </div>
              </div>

              {activeStage && (
                <div
                  className="rounded-xl border p-3"
                  style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-surface-solid)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span>
                      {isAr ? 'المرحلة الحالية:' : 'Active Stage:'}{' '}
                      <strong style={{ color: 'var(--brand-teal-ink)' }}>
                        {STAGE_META[activeStage.stage]?.[lang] ?? activeStage.stage}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1" style={{ color: 'var(--ink-muted)' }}>
                      <UserCircle size={14} />
                      {activeStage.assignedTechnicianName || (isAr ? 'غير معين لفني' : 'Unassigned')}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {activeStage.status !== StageStatus.Completed && (
                      <button
                        type="button"
                        disabled={completeStageMutation.isPending}
                        onClick={() => completeStageMutation.mutate()}
                        className="btn-primary inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                      >
                        <CheckCircle size={15} />
                        {isAr ? 'إنهاء المرحلة والانتقال للتالية' : 'Complete Stage'}
                      </button>
                    )}

                    {canAssign && (
                      <div className="flex items-center gap-1.5">
                        <select
                          value={selectedTechId}
                          onChange={(e) => setSelectedTechId(e.target.value)}
                          className="rounded-xl border px-2.5 py-2 text-xs font-semibold"
                          style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-surface-subtle)' }}
                        >
                          <option value="">{isAr ? 'تعيين فني...' : 'Assign tech...'}</option>
                          {(techsQuery.data ?? []).map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.fullName}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!selectedTechId || assignTechMutation.isPending}
                          onClick={() => assignTechMutation.mutate()}
                          className="btn-surface cursor-pointer rounded-xl px-3 py-2 text-xs font-bold disabled:opacity-40"
                        >
                          {isAr ? 'تعيين' : 'Assign'}
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        onOpenCase(scannedCase.id)
                        onClose()
                      }}
                      className="btn-surface ms-auto inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold"
                    >
                      <ArrowSquareOut size={14} />
                      {isAr ? 'فتح التفاصيل' : 'Open Case'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
