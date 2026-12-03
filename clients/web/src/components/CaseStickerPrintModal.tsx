import { Barcode, Printer, QrCode, WarningCircle, X } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { fmtDate } from '../api/enums'
import type { Lang } from '../i18n/translations'

export interface StickerCaseInfo {
  caseNumber: string
  patientName: string
  doctorNameAr: string
  clinicName?: string | null
  serviceSummary: string
  totalUnits: number
  shade: string
  dueDateUtc: string
  isUrgent?: boolean
  isRemake?: boolean
  labNameAr?: string | null
}

interface CaseStickerPrintModalProps {
  lang: Lang
  info: StickerCaseInfo
  onClose: () => void
}

// Self-contained Code128B encoder -> SVG bar widths (works 100% offline with zero external libraries)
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
  const codes: number[] = [104] // Start Code B
  let checksum = 104
  for (let i = 0; i < safe.length; i++) {
    const val = safe.charCodeAt(i) - 32
    codes.push(val)
    checksum += val * (i + 1)
  }
  codes.push(checksum % 103)
  codes.push(106) // Stop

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

// Deterministic high-contrast 21x21 visual matrix with standard finder patterns (plus real Code128 above for USB/camera scanners)
function buildQrMatrixSvg(payload: string, size = 68): string {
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

  // Deterministic bit stream from payload hash
  let h = 2166136261
  for (let i = 0; i < payload.length; i++) {
    h ^= payload.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const inFinder =
        (r < 8 && c < 8) || (r < 8 && c >= n - 8) || (r >= n - 8 && c < 8)
      if (inFinder) continue
      if (r === 6 || c === 6) {
        grid[r][c] = (r + c) % 2 === 0 ? 1 : 0
        continue
      }
      h ^= (r * 31 + c * 17 + payload.charCodeAt((r + c) % payload.length))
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

type LabelPreset = '50x30' | '60x40' | 'a4-4up'

export function CaseStickerPrintModal({ lang, info, onClose }: CaseStickerPrintModalProps) {
  const [preset, setPreset] = useState<LabelPreset>('60x40')
  const isAr = lang === 'ar'

  const barcodeSvg = useMemo(() => buildCode128SvgMarkup(info.caseNumber, 36), [info.caseNumber])
  const qrSvg = useMemo(() => buildQrMatrixSvg(`DENTERP:CASE:${info.caseNumber}`, 64), [info.caseNumber])

  const buildStickerHtml = () => {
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

  const handlePrint = () => {
    const pageCss =
      preset === '50x30'
        ? '@page { size: 50mm 30mm; margin: 1.5mm; } body { width: 47mm; }'
        : preset === '60x40'
          ? '@page { size: 60mm 40mm; margin: 2mm; } body { width: 56mm; }'
          : '@page { size: A4 portrait; margin: 10mm; } .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8mm; }'

    const content =
      preset === 'a4-4up'
        ? `<div class="grid">${Array.from({ length: 4 }).map(() => buildStickerHtml()).join('')}</div>`
        : buildStickerHtml()

    const win = window.open('', '_blank', 'width=680,height=560')
    if (!win) return
    win.document.write(`<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<title>Sticker — ${escapeHtml(info.caseNumber)}</title>
<style>
  ${pageCss}
  * { box-sizing: border-box; font-family: 'Segoe UI', Tahoma, Arial, sans-serif; }
  body { margin: 0; color: #111; background: #fff; }
  .sticker { border: 1.5px solid #111; border-radius: 5px; padding: 5px 6px; page-break-inside: avoid; }
  .top { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #ddd; padding-bottom: 3px; margin-bottom: 4px; }
  .lab { font-size: 9px; font-weight: 700; color: #444; }
  .case-no { font-size: 13px; font-weight: 900; font-family: Consolas, monospace; letter-spacing: 0.4px; }
  .badge { font-size: 8.5px; font-weight: 900; padding: 2px 5px; border-radius: 4px; color: #fff; }
  .badge.remake { background: #dc2626; }
  .badge.urgent { background: #ea580c; }
  .mid { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
  .meta { font-size: 9.5px; line-height: 1.45; flex: 1; }
  .qr { flex-shrink: 0; border: 1px solid #e5e7eb; padding: 2px; border-radius: 3px; }
  .barcode-wrap { margin-top: 4px; text-align: center; border-top: 1px dashed #ccc; padding-top: 3px; }
  .code-text { font-size: 9px; font-family: Consolas, monospace; font-weight: 700; letter-spacing: 1px; margin-top: 1px; }
</style>
</head>
<body>${content}<script>window.onload = function(){ window.print(); };</script></body>
</html>`)
    win.document.close()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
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
            <Barcode weight="duotone" size={22} style={{ color: 'var(--brand-teal-ink)' }} />
            <div>
              <h3 className="text-sm font-extrabold">
                {isAr ? 'طباعة ستيكر باركود لعلبة الحالة' : 'Print Case Box Barcode Sticker'}
              </h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {isAr ? 'جاهز للطباعة الحرارية (Thermal) والمسح بالـ Scanner أو كاميرا الموبايل' : 'Thermal & A4 label ready for USB/camera scan'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-surface flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl"
          >
            <X weight="bold" size={15} />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Size preset selector */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['60x40', isAr ? 'ستيكر حراري 60×40 مم (الأشهر)' : '60×40mm Thermal'],
                ['50x30', isAr ? 'ستيكر صغير 50×30 مم' : '50×30mm Compact'],
                ['a4-4up', isAr ? 'ورقة A4 (4 نسخ)' : 'A4 Sheet (4-up)'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setPreset(k)}
                className="cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold transition"
                style={{
                  background: preset === k ? 'var(--brand-teal)' : 'var(--bg-subtle)',
                  color: preset === k ? '#fff' : 'var(--text-secondary)',
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Crisp white label live preview */}
          <div className="mx-auto max-w-md rounded-2xl border-2 border-dashed border-slate-300 bg-white p-4 text-slate-900 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <div>
                <div className="text-[10px] font-bold text-slate-500">{info.labNameAr || 'Dent ERP Lab'}</div>
                <bdi dir="ltr" className="font-mono-code text-base font-black text-slate-900">
                  {info.caseNumber}
                </bdi>
              </div>
              {info.isRemake ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                  <WarningCircle weight="bold" size={12} /> REMAKE
                </span>
              ) : info.isUrgent ? (
                <span className="rounded-md bg-orange-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                  {isAr ? 'مستعجل' : 'URGENT'}
                </span>
              ) : (
                <QrCode weight="duotone" size={18} className="text-slate-400" />
              )}
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-3">
              <div className="space-y-1 text-xs">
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
                  <span className="font-bold text-slate-500">{isAr ? 'التسليم:' : 'Due:'}</span> {fmtDate(info.dueDateUtc)}
                </div>
              </div>
              <div
                className="shrink-0 rounded border border-slate-200 p-1"
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
            </div>

            <div className="mt-3 border-t border-dashed border-slate-300 pt-2 text-center">
              <div className="mx-auto max-w-[260px]" dangerouslySetInnerHTML={{ __html: barcodeSvg }} />
              <bdi dir="ltr" className="font-mono-code mt-1 block text-[11px] font-bold tracking-widest text-slate-800">
                {info.caseNumber}
              </bdi>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="btn-surface cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold"
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="btn-primary inline-flex cursor-pointer items-center gap-2 rounded-xl px-5 py-2 text-xs font-bold"
            >
              <Printer weight="duotone" size={16} />
              {isAr ? 'طباعة الستيكر الآن' : 'Print Sticker Now'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
