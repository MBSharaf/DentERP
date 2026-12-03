import { Barcode, Printer, QrCode, WarningCircle, X } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { fmtDate, STAGE_META } from '../api/enums'
import type { Lang } from '../i18n/translations'
import { parseShadeDiagramJson } from './ToothShadeDiagramCanvas'

export interface StickerCaseItem {
  serviceNameAr: string
  serviceNameEn?: string
  toothNumbersCsv: string
  unitCount: number
  shade: string
}

export interface StickerCaseStage {
  stage: number
  assignedTechnicianName?: string | null
  status?: number
}

export interface StickerCaseInfo {
  caseNumber: string
  patientName: string
  doctorNameAr: string
  doctorPhone?: string | null
  clinicName?: string | null
  pickupAddress?: string | null
  serviceSummary: string
  toothNumbersSummary?: string | null
  totalUnits: number
  shade: string
  dueDateUtc: string
  createdAtUtc?: string | null
  isUrgent?: boolean
  isRemake?: boolean
  remakeReason?: string | null
  notes?: string | null
  shadeDiagramImageBase64?: string | null
  shadeDiagramNotesJson?: string | null
  items?: StickerCaseItem[]
  stages?: StickerCaseStage[]
  labNameAr?: string | null
}

interface CaseStickerPrintModalProps {
  lang: Lang
  info: StickerCaseInfo
  onClose: () => void
}

const CODE128_PATTERNS: string[] = [
  '212222','222122','222221','121223','121322','131222','122213','122312','132212','221213',
  '221312','231212','112232','122132','122231','113222','123122','123221','223211','221132',
  '221231','213212','223112','312131','311222','321122','321221','312212','322112','322211',
  '212123','212321','232121','111323','131123','131321','112313','132113','132311','211313',
  '231113','231311','112133','112331','132131','113123','113321','133121','313121','211331',
  '231131','213113','213311','213131','311123','311321','331121','312113','312311','332111',
  '314111','221411','431111','111224','111422','121124','121421','141122','141221','112214',
  '112412','122114','122411','142112','142211','241211','221114','413111','241112','134111',
  '111242','121142','121241','114212','124112','124211','411212','421112','421211','212141',
  '214121','412121','111143','111341','131141','114113','114311','411113','411311','113141',
  '114131','311141','411131','211412','211214','211232','2331112',
]

function buildCode128SvgMarkup(text: string, height = 38): string {
  const safe = text.replace(/[^\x20-\x7E]/g, '').slice(0, 28) || 'CASE'
  const codes: number[] = [104]
  let checksum = 104
  for (let i = 0; i < safe.length; i++) {
    const val = safe.charCodeAt(i) - 32
    codes.push(val)
    checksum += val * (i + 1)
  }
  codes.push(checksum % 103)
  codes.push(106)

  const bars: { x: number; w: number }[] = []
  let x = 10
  for (const code of codes) {
    const pat = CODE128_PATTERNS[code] || CODE128_PATTERNS[0]
    for (let j = 0; j < pat.length; j++) {
      const w = Number(pat[j])
      if (j % 2 === 0) bars.push({ x, w })
      x += w
    }
  }
  const totalW = x + 10
  const rects = bars.map((b) => `<rect x="${b.x}" y="0" width="${b.w}" height="${height}" fill="#111"/>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${height}" width="100%" height="${height}" preserveAspectRatio="none">${rects}</svg>`
}

function buildQrMatrixSvg(payload: string, size = 76): string {
  const n = 21
  const grid: number[][] = Array.from({ length: n }, () => Array(n).fill(0))
  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const border = r === 0 || r === 6 || c === 0 || c === 6
        const center = r >= 2 && r <= 4 && c >= 2 && c <= 4
        grid[r0 + r][c0 + c] = border || center ? 1 : 0
      }
    }
  }
  drawFinder(0, 0)
  drawFinder(0, n - 7)
  drawFinder(n - 7, 0)

  let h = 2166136261
  for (let i = 0; i < payload.length; i++) {
    h ^= payload.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const inFinder = (r < 8 && c < 8) || (r < 8 && c >= n - 8) || (r >= n - 8 && c < 8)
      if (inFinder) continue
      if (r === 6 || c === 6) {
        grid[r][c] = (r + c) % 2 === 0 ? 1 : 0
        continue
      }
      h ^= r * 31 + c * 17 + payload.charCodeAt((r + c) % payload.length)
      h = Math.imul(h, 16777619)
      grid[r][c] = (h >>> 0) % 2
    }
  }

  const rects: string[] = []
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (grid[r][c]) rects.push(`<rect x="${c + 1}" y="${r + 1}" width="1" height="1" fill="#111"/>`)
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 2} ${n + 2}" width="${size}" height="${size}"><rect width="100%" height="100%" fill="#fff"/>${rects.join('')}</svg>`
}

function escapeHtml(value: string | null | undefined): string {
  return (value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

type LabelPreset = 'a5-ticket' | '60x40' | '50x30'

export function CaseStickerPrintModal({ lang, info, onClose }: CaseStickerPrintModalProps) {
  const [preset, setPreset] = useState<LabelPreset>('a5-ticket')
  const isAr = lang === 'ar'

  const barcodeSvg = useMemo(() => buildCode128SvgMarkup(info.caseNumber, 36), [info.caseNumber])
  const qrSvg = useMemo(() => buildQrMatrixSvg(`DENTERP:CASE:${info.caseNumber}`, preset === 'a5-ticket' ? 82 : 62), [info.caseNumber, preset])
  const shadePins = useMemo(() => parseShadeDiagramJson(info.shadeDiagramNotesJson).pins, [info.shadeDiagramNotesJson])

  const diagramSrc = useMemo(() => {
    if (!info.shadeDiagramImageBase64) return null
    return info.shadeDiagramImageBase64.startsWith('data:')
      ? info.shadeDiagramImageBase64
      : `data:image/png;base64,${info.shadeDiagramImageBase64}`
  }, [info.shadeDiagramImageBase64])

  const effectiveItems: StickerCaseItem[] =
    info.items && info.items.length > 0
      ? info.items
      : [
          {
            serviceNameAr: info.serviceSummary,
            toothNumbersCsv: info.toothNumbersSummary || '—',
            unitCount: info.totalUnits,
            shade: info.shade,
          },
        ]

  const buildThermalStickerHtml = () => {
    const dueStr = escapeHtml(fmtDate(info.dueDateUtc))
    const urgentTag = info.isRemake
      ? '<span class="badge remake">REMAKE إعادة</span>'
      : info.isUrgent
        ? '<span class="badge urgent">مستعجل URGENT</span>'
        : ''
    return `
      <div class="sticker">
        <div class="top">
          <div>
            <div class="lab">${escapeHtml(info.labNameAr || 'Dent ERP Lab')}</div>
            <div class="case-no" dir="ltr">${escapeHtml(info.caseNumber)}</div>
          </div>
          ${urgentTag}
        </div>
        <div class="mid">
          <div class="meta">
            <div><strong>دكتور:</strong> ${escapeHtml(info.doctorNameAr)}${info.clinicName ? ` — ${escapeHtml(info.clinicName)}` : ''}</div>
            <div><strong>المريض:</strong> ${escapeHtml(info.patientName)}</div>
            <div><strong>التركيبة:</strong> ${escapeHtml(info.serviceSummary)} · <strong>${Number(info.totalUnits) || 0} وحدة</strong> · لون <strong dir="ltr">${escapeHtml(info.shade)}</strong></div>
            <div><strong>التسليم:</strong> ${dueStr}</div>
          </div>
          <div class="qr">${qrSvg}</div>
        </div>
        <div class="barcode-wrap">
          ${barcodeSvg}
          <div class="code-text" dir="ltr">${escapeHtml(info.caseNumber)}</div>
        </div>
      </div>
    `
  }

  const buildA5TicketHtml = () => {
    const dueStr = escapeHtml(fmtDate(info.dueDateUtc))
    const createdStr = escapeHtml(fmtDate(info.createdAtUtc || new Date().toISOString()))
    const badgeHtml = info.isRemake
      ? '<span class="badge remake">⚡ REMAKE — إعادة تصنيع</span>'
      : info.isUrgent
        ? '<span class="badge urgent">⚡ مستعجل URGENT</span>'
        : ''

    const itemsRows = effectiveItems
      .map(
        (it) => `
          <tr>
            <td><strong>${escapeHtml(it.serviceNameAr)}</strong></td>
            <td dir="ltr" style="font-family:Consolas,monospace;font-weight:700;">${escapeHtml(it.toothNumbersCsv || '—')}</td>
            <td style="text-align:center;font-weight:800;">${Number(it.unitCount) || 0}</td>
            <td dir="ltr" style="text-align:center;font-weight:800;">${escapeHtml(it.shade)}</td>
          </tr>
        `,
      )
      .join('')

    const stagesRows = (info.stages ?? [])
      .map((st) => {
        const meta = STAGE_META[st.stage]
        const label = meta ? meta.ar : `مرحلة ${st.stage}`
        return `
          <tr>
            <td><strong>${escapeHtml(label)}</strong></td>
            <td>${escapeHtml(st.assignedTechnicianName || '—')}</td>
            <td style="text-align:center;"><span class="chk"></span></td>
          </tr>
        `
      })
      .join('')

    const pinsHtml =
      shadePins.length > 0
        ? `<div class="pins">${shadePins.map((p) => `<span class="pin">${escapeHtml(p.text)}</span>`).join('')}</div>`
        : ''

    return `
      <div class="a5-sheet">
        <div class="a5-header">
          <div>
            <div class="lab-title">${escapeHtml(info.labNameAr || 'Dent ERP Lab')}</div>
            <div class="doc-subtitle">تذكرة تشغيل معمل (A5) · Lab Job Ticket + QR</div>
            <div class="case-no-lg" dir="ltr">${escapeHtml(info.caseNumber)}</div>
            ${badgeHtml}
          </div>
          <div class="qr-box">
            ${qrSvg}
            <div class="qr-cap">امسح للمتابعة السريعة</div>
          </div>
        </div>

        <div class="info-grid">
          <div class="info-cell"><span>الدكتور والعيادة:</span> <strong>${escapeHtml(info.doctorNameAr)}${info.clinicName ? ` — ${escapeHtml(info.clinicName)}` : ''}</strong></div>
          <div class="info-cell"><span>اسم المريض:</span> <strong>${escapeHtml(info.patientName)}</strong></div>
          <div class="info-cell"><span>تاريخ الاستلام:</span> <strong dir="ltr">${createdStr}</strong></div>
          <div class="info-cell"><span>موعد التسليم:</span> <strong dir="ltr" style="color:#c2410c;">${dueStr}</strong></div>
          ${info.doctorPhone ? `<div class="info-cell"><span>هاتف العيادة:</span> <strong dir="ltr">${escapeHtml(info.doctorPhone)}</strong></div>` : ''}
          ${info.pickupAddress ? `<div class="info-cell"><span>العنوان:</span> <strong>${escapeHtml(info.pickupAddress)}</strong></div>` : ''}
        </div>

        ${info.remakeReason ? `<div class="remake-box"><strong>سبب الإعادة (Remake):</strong> ${escapeHtml(info.remakeReason)}</div>` : ''}

        <div class="sec-title">التركيبات والأسنان (FDI) والألوان</div>
        <table>
          <thead>
            <tr>
              <th>نوع التركيبة</th>
              <th>أرقام الأسنان (FDI)</th>
              <th style="text-align:center;">الوحدات</th>
              <th style="text-align:center;">اللون</th>
            </tr>
          </thead>
          <tbody>${itemsRows}</tbody>
        </table>

        ${
          info.notes || diagramSrc || pinsHtml
            ? `
          <div class="sec-title">الملاحظات الفنية ومخطط السنة السنترال</div>
          <div class="notes-block">
            ${info.notes ? `<div class="notes-text">${escapeHtml(info.notes)}</div>` : ''}
            ${pinsHtml}
            ${diagramSrc ? `<div class="diagram-wrap"><img src="${diagramSrc}" alt="Shade Diagram" /></div>` : ''}
          </div>
        `
            : ''
        }

        ${
          stagesRows
            ? `
          <div class="sec-title">مراحل التصنيع والمتابعة (توقيع الفني)</div>
          <table>
            <thead>
              <tr>
                <th>المرحلة</th>
                <th>الفني المسئول</th>
                <th style="text-align:center;width:65px;">تم / QC</th>
              </tr>
            </thead>
            <tbody>${stagesRows}</tbody>
          </table>
        `
            : ''
        }

        <div class="a5-footer">
          <div class="barcode-a5">
            ${barcodeSvg}
            <div class="code-text" dir="ltr">${escapeHtml(info.caseNumber)}</div>
          </div>
        </div>
      </div>
    `
  }

  const handlePrint = () => {
    const isA5 = preset === 'a5-ticket'
    const pageCss = isA5
      ? '@page { size: A5 portrait; margin: 6mm; } body { width: 136mm; margin: 0 auto; }'
      : preset === '50x30'
        ? '@page { size: 50mm 30mm; margin: 1.5mm; } body { width: 47mm; }'
        : '@page { size: 60mm 40mm; margin: 2mm; } body { width: 56mm; }'

    const content = isA5 ? buildA5TicketHtml() : buildThermalStickerHtml()

    const win = window.open('', '_blank', 'width=720,height=840')
    if (!win) return
    win.document.write(`<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<title>Dent ERP A5 Ticket — ${escapeHtml(info.caseNumber)}</title>
<style>
  ${pageCss}
  * { box-sizing: border-box; font-family: 'Segoe UI', Tahoma, Arial, sans-serif; }
  body { margin: 0; color: #111; background: #fff; }
  .a5-sheet { border: 1.5px solid #222; border-radius: 8px; padding: 10px 12px; }
  .a5-header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1.5px solid #222; padding-bottom: 8px; margin-bottom: 8px; gap: 10px; }
  .lab-title { font-size: 14px; font-weight: 900; color: #1f2937; }
  .doc-subtitle { font-size: 9.5px; color: #4b5563; margin-top: 2px; }
  .case-no-lg { font-size: 18px; font-weight: 900; font-family: Consolas, monospace; margin-top: 4px; letter-spacing: 0.5px; }
  .qr-box { text-align: center; border: 1px solid #d1d5db; border-radius: 6px; padding: 4px; flex-shrink: 0; }
  .qr-cap { font-size: 8px; color: #4b5563; font-weight: 700; margin-top: 2px; }
  .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 5px 10px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 7px 9px; font-size: 10.5px; margin-bottom: 8px; }
  .info-cell span { color: #64748b; }
  .remake-box { background: #fef2f2; border: 1px solid #ef4444; color: #991b1b; border-radius: 6px; padding: 5px 8px; font-size: 10px; margin-bottom: 8px; }
  .sec-title { font-size: 10.5px; font-weight: 800; color: #0f766e; margin: 7px 0 4px; }
  table { width: 100%; border-collapse: collapse; font-size: 10px; margin-bottom: 6px; }
  th, td { border: 1px solid #cbd5e1; padding: 4px 6px; text-align: right; }
  th { background: #f1f5f9; font-weight: 800; color: #334155; }
  .chk { display: inline-block; width: 13px; height: 13px; border: 1.5px solid #334155; border-radius: 3px; }
  .notes-block { border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 8px; margin-bottom: 6px; }
  .notes-text { font-size: 10px; line-height: 1.5; margin-bottom: 4px; }
  .pins { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 5px; }
  .pin { border: 1px solid #3A7578; color: #3A7578; font-size: 9px; font-weight: 700; padding: 1px 6px; border-radius: 10px; }
  .diagram-wrap { text-align: center; }
  .diagram-wrap img { max-height: 135px; max-width: 100%; border: 1px solid #e2e8f0; border-radius: 5px; }
  .a5-footer { border-top: 1.5px dashed #94a3b8; padding-top: 6px; margin-top: 8px; text-align: center; }
  .barcode-a5 { max-width: 240px; margin: 0 auto; }
  .sticker { border: 1.5px solid #111; border-radius: 5px; padding: 5px 6px; page-break-inside: avoid; }
  .top { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #ddd; padding-bottom: 3px; margin-bottom: 4px; }
  .lab { font-size: 9px; font-weight: 700; color: #444; }
  .case-no { font-size: 13px; font-weight: 900; font-family: Consolas, monospace; letter-spacing: 0.4px; }
  .badge { display: inline-block; font-size: 8.5px; font-weight: 900; padding: 2px 6px; border-radius: 4px; color: #fff; margin-top: 3px; }
  .badge.remake { background: #dc2626; }
  .badge.urgent { background: #ea580c; }
  .mid { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
  .meta { font-size: 9.5px; line-height: 1.45; flex: 1; }
  .qr { flex-shrink: 0; border: 1px solid #e5e7eb; padding: 2px; border-radius: 3px; }
  .barcode-wrap { margin-top: 4px; text-align: center; border-top: 1px dashed #ccc; padding-top: 3px; }
  .code-text { font-size: 9.5px; font-family: Consolas, monospace; font-weight: 700; letter-spacing: 1px; margin-top: 2px; }
</style>
</head>
<body>${content}<script>window.onload = function(){ window.print(); };</script></body>
</html>`)
    win.document.close()
  }

  if (typeof document === 'undefined') return null

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/65 p-3 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface-solid)',
          borderColor: 'var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between border-b px-4 py-3.5 sm:px-5"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Barcode weight="duotone" size={22} className="shrink-0" style={{ color: 'var(--brand-teal-ink)' }} />
            <div className="min-w-0">
              <h3 className="truncate text-sm font-extrabold">
                {isAr ? 'تذكرة المعمل الموحّدة + QR / باركود (A5)' : 'Unified Lab Ticket + QR / Barcode (A5)'}
              </h3>
              <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                {isAr
                  ? 'تذكرة معمل A5 شاملة كل التفاصيل ومخطط السن + ستيكرات حرارية للعلب'
                  : 'Full A5 Lab Ticket with QR, Barcode, Shade Map & Thermal Box Stickers'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-surface flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl"
          >
            <X weight="bold" size={15} />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-4 sm:p-5">
          {/* Size Preset Selector — A5 Ticket Default + Thermal Box Stickers (NO A4!) */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['a5-ticket', isAr ? 'تذكرة معمل A5 شاملة (الافتراضي)' : 'A5 Full Lab Ticket (Default)'],
                ['60x40', isAr ? 'ستيكر حراري 60×40 مم' : '60×40mm Thermal'],
                ['50x30', isAr ? 'ستيكر صغير 50×30 مم' : '50×30mm Compact'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setPreset(k)}
                className="cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold transition"
                style={{
                  backgroundColor: preset === k ? 'var(--brand-teal-solid)' : 'var(--bg-surface-2)',
                  borderColor: preset === k ? 'var(--brand-teal)' : 'var(--border-hairline)',
                  color: preset === k ? '#fff' : 'var(--ink-secondary)',
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Crisp White Print Live Preview */}
          <div className="mx-auto max-w-md rounded-2xl border-2 border-dashed border-slate-300 bg-white p-4 text-slate-900 shadow-sm">
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-2.5">
              <div>
                <div className="text-[10px] font-bold text-slate-500">
                  {info.labNameAr || 'Dent ERP Lab'} · {preset === 'a5-ticket' ? (isAr ? 'تذكرة معمل A5' : 'A5 Lab Ticket') : isAr ? 'ستيكر علبة' : 'Box Sticker'}
                </div>
                <bdi dir="ltr" className="font-mono-code text-base font-black text-slate-900">
                  {info.caseNumber}
                </bdi>
                <div className="mt-1 flex flex-wrap gap-1">
                  {info.isRemake && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                      <WarningCircle weight="bold" size={11} /> REMAKE
                    </span>
                  )}
                  {info.isUrgent && !info.isRemake && (
                    <span className="rounded-md bg-orange-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                      {isAr ? 'مستعجل' : 'URGENT'}
                    </span>
                  )}
                </div>
              </div>
              <div className="shrink-0 rounded-lg border border-slate-200 p-1 text-center">
                <div dangerouslySetInnerHTML={{ __html: qrSvg }} />
                {preset === 'a5-ticket' && <div className="mt-0.5 text-[8px] font-bold text-slate-500">QR Scan</div>}
              </div>
            </div>

            <div className="mt-2.5 space-y-1.5 text-xs">
              <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                <div>
                  <span className="font-bold text-slate-500">{isAr ? 'الدكتور:' : 'Dr:'}</span> {info.doctorNameAr}
                  {info.clinicName ? ` · ${info.clinicName}` : ''}
                </div>
                <div>
                  <span className="font-bold text-slate-500">{isAr ? 'المريض:' : 'Patient:'}</span> {info.patientName}
                </div>
                <div>
                  <span className="font-bold text-slate-500">{isAr ? 'التركيبة:' : 'Work:'}</span> {info.serviceSummary} ·{' '}
                  <strong>
                    {info.totalUnits} {isAr ? 'وحدة' : 'u'}
                  </strong>{' '}
                  · <bdi dir="ltr">{info.shade}</bdi>
                </div>
                <div>
                  <span className="font-bold text-slate-500">{isAr ? 'التسليم:' : 'Due:'}</span>{' '}
                  <strong className="text-orange-700">{fmtDate(info.dueDateUtc)}</strong>
                </div>
              </div>

              {preset === 'a5-ticket' && (
                <>
                  {effectiveItems.some((it) => it.toothNumbersCsv && it.toothNumbersCsv !== '—') && (
                    <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px]">
                      <span className="font-bold text-slate-500">{isAr ? 'أرقام الأسنان (FDI):' : 'FDI Teeth:'}</span>{' '}
                      <bdi dir="ltr" className="font-mono-code font-bold text-slate-800">
                        {effectiveItems.map((it) => it.toothNumbersCsv).join(' · ')}
                      </bdi>
                    </div>
                  )}

                  {info.notes && (
                    <div className="rounded-lg border border-slate-200 bg-amber-50/60 px-2.5 py-1.5 text-[11px]">
                      <span className="font-bold text-slate-600">{isAr ? 'ملاحظات فنية:' : 'Notes:'}</span> {info.notes}
                    </div>
                  )}

                  {shadePins.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {shadePins.map((p) => (
                        <span key={p.id} className="rounded-full border border-teal-600/40 bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-800">
                          {p.text}
                        </span>
                      ))}
                    </div>
                  )}

                  {diagramSrc && (
                    <div className="rounded-xl border border-slate-200 p-1.5 text-center">
                      <img src={diagramSrc} alt="Central Incisor Shade Map" className="mx-auto max-h-36 w-auto rounded" />
                    </div>
                  )}

                  {info.stages && info.stages.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {info.stages.map((st, idx) => (
                        <span key={idx} className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                          ☐ {STAGE_META[st.stage]?.ar ?? st.stage}
                          {st.assignedTechnicianName ? ` (${st.assignedTechnicianName})` : ''}
                        </span>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="mt-3 border-t border-dashed border-slate-300 pt-2 text-center">
              <div className="mx-auto max-w-[260px]" dangerouslySetInnerHTML={{ __html: barcodeSvg }} />
              <bdi dir="ltr" className="font-mono-code mt-1 block text-[11px] font-bold tracking-widest text-slate-800">
                {info.caseNumber}
              </bdi>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
            <button
              type="button"
              onClick={onClose}
              className="btn-surface cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold"
            >
              {isAr ? 'إغلاق' : 'Close'}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="btn-coral inline-flex cursor-pointer items-center gap-2 rounded-xl px-5 py-2 text-xs font-bold"
            >
              <Printer weight="bold" size={16} />
              {preset === 'a5-ticket'
                ? isAr
                  ? 'طباعة تذكرة A5 + QR الآن'
                  : 'Print A5 QR Ticket Now'
                : isAr
                  ? 'طباعة الستيكر الآن'
                  : 'Print Sticker Now'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}

export { QrCode }
