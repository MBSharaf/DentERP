import { ArrowCounterClockwise, Eraser, PencilSimple, TextT, Trash } from '@phosphor-icons/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Lang } from '../i18n/translations'

interface Stroke {
  color: string
  width: number
  points: { x: number; y: number }[]
}

interface TextPin {
  id: string
  x: number
  y: number
  text: string
  color: string
}

interface ToothShadeDiagramCanvasProps {
  lang: Lang
  initialNotesJson?: string | null
  onChange: (imageDataUrl: string | null, notesJson: string) => void
}

const PEN_COLORS = [
  { color: '#303841', labelAr: 'قلم رمادي داكن', labelEn: 'Charcoal' },
  { color: '#3A7578', labelAr: 'شفافية قاطعة (أزرق/تيل)', labelEn: 'Incisal Teal' },
  { color: '#FF5722', labelAr: 'تحديد / تنبيه', labelEn: 'Highlight Coral' },
  { color: '#B45309', labelAr: 'لون عنق السن (دافئ)', labelEn: 'Cervical Warm' },
]

const W = 440
const H = 290

function drawCentralIncisorWatermark(ctx: CanvasRenderingContext2D, lang: Lang) {
  ctx.save()
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, W, H)

  // Subtle grid background
  ctx.strokeStyle = 'rgba(118, 171, 174, 0.08)'
  ctx.lineWidth = 1
  for (let gx = 20; gx < W; gx += 20) {
    ctx.beginPath()
    ctx.moveTo(gx, 0)
    ctx.lineTo(gx, H)
    ctx.stroke()
  }
  for (let gy = 20; gy < H; gy += 20) {
    ctx.beginPath()
    ctx.moveTo(0, gy)
    ctx.lineTo(W, gy)
    ctx.stroke()
  }

  // Subtle anatomical Central Incisor (Labial silhouette) centered horizontally
  const cx = W / 2
  ctx.save()
  ctx.beginPath()
  // Cervical gumline arch (top) -> smooth labial contour -> incisal edge (bottom)
  ctx.moveTo(cx - 56, 56)
  ctx.bezierCurveTo(cx - 42, 24, cx + 42, 24, cx + 56, 56) // Cervical curve
  ctx.bezierCurveTo(cx + 76, 108, cx + 78, 185, cx + 68, 242) // Distal side (slightly more rounded)
  ctx.quadraticCurveTo(cx + 62, 258, cx + 42, 258) // Disto-incisal rounded corner
  ctx.lineTo(cx - 52, 258) // Incisal edge
  ctx.quadraticCurveTo(cx - 68, 258, cx - 68, 240) // Mesio-incisal sharp corner
  ctx.bezierCurveTo(cx - 72, 180, cx - 72, 106, cx - 56, 56) // Mesial contour
  ctx.closePath()

  ctx.fillStyle = 'rgba(239, 230, 206, 0.24)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(48, 56, 65, 0.30)'
  ctx.lineWidth = 1.6
  ctx.stroke()

  // Clip inside the central incisor to draw subtle clinical third guides (Cervical / Middle / Incisal + Mesial/Distal)
  ctx.clip()
  ctx.setLineDash([5, 5])
  ctx.strokeStyle = 'rgba(58, 117, 120, 0.32)'
  ctx.lineWidth = 1.1

  // Horizontal thirds
  ctx.beginPath()
  ctx.moveTo(cx - 85, 112)
  ctx.lineTo(cx + 85, 112)
  ctx.moveTo(cx - 85, 186)
  ctx.lineTo(cx + 85, 186)
  ctx.stroke()

  // Vertical thirds (Mesial / Center / Distal)
  ctx.strokeStyle = 'rgba(58, 117, 120, 0.22)'
  ctx.beginPath()
  ctx.moveTo(cx - 24, 24)
  ctx.lineTo(cx - 24, 265)
  ctx.moveTo(cx + 24, 24)
  ctx.lineTo(cx + 24, 265)
  ctx.stroke()

  // Subtle developmental mamelon / translucency arc at incisal edge
  ctx.setLineDash([3, 3])
  ctx.strokeStyle = 'rgba(118, 171, 174, 0.35)'
  ctx.beginPath()
  ctx.moveTo(cx - 60, 232)
  ctx.quadraticCurveTo(cx - 32, 220, cx - 18, 234)
  ctx.quadraticCurveTo(cx, 218, cx + 18, 234)
  ctx.quadraticCurveTo(cx + 38, 222, cx + 60, 232)
  ctx.stroke()
  ctx.restore()

  // Subtle side zone captions outside the tooth
  ctx.setLineDash([])
  ctx.fillStyle = 'rgba(91, 101, 114, 0.65)'
  ctx.font = '600 10px "Inter", "Noto Sans Arabic", sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText(lang === 'ar' ? 'العنق (Cervical)' : 'Cervical', 14, 78)
  ctx.fillText(lang === 'ar' ? 'الوسط (Middle)' : 'Middle', 14, 152)
  ctx.fillText(lang === 'ar' ? 'القاطع (Incisal)' : 'Incisal', 14, 224)

  ctx.textAlign = 'right'
  ctx.fillText('M', cx - 80, 152)
  ctx.textAlign = 'left'
  ctx.fillText('D', cx + 80, 152)
  ctx.restore()
}

export function ToothShadeDiagramCanvas({
  lang,
  initialNotesJson,
  onChange,
}: ToothShadeDiagramCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [tool, setTool] = useState<'text' | 'draw'>('text')
  const [color, setColor] = useState(PEN_COLORS[0].color)
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const [pins, setPins] = useState<TextPin[]>(() => {
    if (!initialNotesJson) return []
    try {
      const parsed = JSON.parse(initialNotesJson) as { pins?: TextPin[] }
      return parsed.pins ?? []
    } catch {
      return []
    }
  })
  const [pendingPin, setPendingPin] = useState<{ x: number; y: number } | null>(null)
  const [pinText, setPinText] = useState('')
  const drawingRef = useRef(false)
  const currentStrokeRef = useRef<Stroke | null>(null)

  const renderCanvas = useCallback(
    (nextStrokes: Stroke[], nextPins: TextPin[], emit = true) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      drawCentralIncisorWatermark(ctx, lang)

      // Draw freehand strokes
      for (const s of nextStrokes) {
        if (s.points.length < 2) continue
        ctx.save()
        ctx.strokeStyle = s.color
        ctx.lineWidth = s.width
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        ctx.beginPath()
        ctx.moveTo(s.points[0].x, s.points[0].y)
        for (let i = 1; i < s.points.length; i++) {
          ctx.lineTo(s.points[i].x, s.points[i].y)
        }
        ctx.stroke()
        ctx.restore()
      }

      // Draw text annotations clearly on top of the central incisor diagram
      for (const p of nextPins) {
        ctx.save()
        ctx.font = '700 12px "Inter", "Noto Sans Arabic", sans-serif'
        const metrics = ctx.measureText(p.text)
        const padX = 6
        const bw = metrics.width + padX * 2
        const bh = 20
        ctx.fillStyle = 'rgba(255, 255, 255, 0.88)'
        ctx.strokeStyle = p.color
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.roundRect(p.x - bw / 2, p.y - bh / 2, bw, bh, 6)
        ctx.fill()
        ctx.stroke()

        ctx.fillStyle = p.color
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(p.text, p.x, p.y + 0.5)
        ctx.restore()
      }

      if (emit) {
        const hasContent = nextStrokes.length > 0 || nextPins.length > 0
        const dataUrl = hasContent ? canvas.toDataURL('image/png') : null
        onChange(dataUrl, JSON.stringify({ pins: nextPins }))
      }
    },
    [lang, onChange],
  )

  useEffect(() => {
    renderCanvas(strokes, pins, false)
  }, [lang, renderCanvas, strokes, pins])

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const scaleX = W / rect.width
    const scaleY = H / rect.height
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    }
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCoords(e)
    if (tool === 'text') {
      setPendingPin(pt)
      setPinText('')
      return
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    drawingRef.current = true
    currentStrokeRef.current = { color, width: 2.4, points: [pt] }
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !currentStrokeRef.current) return
    const pt = getCoords(e)
    currentStrokeRef.current.points.push(pt)
    renderCanvas([...strokes, currentStrokeRef.current], pins, false)
  }

  const handlePointerUp = () => {
    if (!drawingRef.current || !currentStrokeRef.current) return
    drawingRef.current = false
    const finished = currentStrokeRef.current
    currentStrokeRef.current = null
    if (finished.points.length >= 2) {
      const next = [...strokes, finished]
      setStrokes(next)
      renderCanvas(next, pins, true)
    }
  }

  const commitPin = () => {
    if (!pendingPin || !pinText.trim()) {
      setPendingPin(null)
      return
    }
    const next = [
      ...pins,
      { id: `${Date.now()}`, x: pendingPin.x, y: pendingPin.y, text: pinText.trim(), color },
    ]
    setPins(next)
    setPendingPin(null)
    setPinText('')
    renderCanvas(strokes, next, true)
  }

  const handleUndo = () => {
    if (tool === 'text' && pins.length > 0) {
      const next = pins.slice(0, -1)
      setPins(next)
      renderCanvas(strokes, next, true)
    } else if (strokes.length > 0) {
      const next = strokes.slice(0, -1)
      setStrokes(next)
      renderCanvas(next, pins, true)
    } else if (pins.length > 0) {
      const next = pins.slice(0, -1)
      setPins(next)
      renderCanvas(strokes, next, true)
    }
  }

  const handleClear = () => {
    setStrokes([])
    setPins([])
    setPendingPin(null)
    renderCanvas([], [], true)
  }

  return (
    <div
      className="space-y-2.5 rounded-2xl border p-3"
      style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
            {lang === 'ar'
              ? 'مخطط سنة سنترال للكتابة وتوزيع الألوان (يُطبع على تذكرة A5)'
              : 'Central Incisor Shade & Notes Diagram (Printed on A5 Ticket)'}
          </p>
          <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
            {tool === 'text'
              ? lang === 'ar'
                ? 'اضغط في أي مكان على السن للكتابة عليه مباشرة (مثال: A2، شفافية، بقعة بيضاء)'
                : 'Click anywhere on the tooth diagram to type a note directly on that zone'
              : lang === 'ar'
                ? 'ارسم بالقلم مباشرة فوق مخطط السن لتوضيح المناطق والشفافية'
                : 'Draw directly on top of the central incisor zones'}
          </p>
        </div>

        {/* Mode & Color Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTool('text')}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition"
            style={{
              backgroundColor: tool === 'text' ? 'var(--brand-teal-solid)' : 'var(--bg-surface-2)',
              color: tool === 'text' ? '#ffffff' : 'var(--ink-secondary)',
            }}
          >
            <TextT weight="bold" size={13} />
            {lang === 'ar' ? 'كتابة' : 'Text'}
          </button>
          <button
            type="button"
            onClick={() => setTool('draw')}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition"
            style={{
              backgroundColor: tool === 'draw' ? 'var(--brand-teal-solid)' : 'var(--bg-surface-2)',
              color: tool === 'draw' ? '#ffffff' : 'var(--ink-secondary)',
            }}
          >
            <PencilSimple weight="bold" size={13} />
            {lang === 'ar' ? 'رسم' : 'Draw'}
          </button>

          <span className="mx-0.5 h-4 w-px bg-[var(--border-hairline)]" />

          {PEN_COLORS.map((c) => (
            <button
              key={c.color}
              type="button"
              title={lang === 'ar' ? c.labelAr : c.labelEn}
              onClick={() => setColor(c.color)}
              className="h-5 w-5 cursor-pointer rounded-full border-2 transition-transform hover:scale-110"
              style={{
                backgroundColor: c.color,
                borderColor: color === c.color ? '#76ABAE' : 'transparent',
                transform: color === c.color ? 'scale(1.15)' : 'scale(1)',
              }}
            />
          ))}

          <button
            type="button"
            onClick={handleUndo}
            title={lang === 'ar' ? 'تراجع' : 'Undo'}
            className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg"
          >
            <ArrowCounterClockwise weight="bold" size={13} />
          </button>
          <button
            type="button"
            onClick={handleClear}
            title={lang === 'ar' ? 'مسح الكل' : 'Clear'}
            className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg"
            style={{ color: 'var(--accent-coral-ink)' }}
          >
            <Eraser weight="duotone" size={13} />
          </button>
        </div>
      </div>

      {/* Interactive Canvas */}
      <div className="relative overflow-hidden rounded-xl border" style={{ borderColor: 'var(--border-hairline)' }}>
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className={`block w-full touch-none select-none ${tool === 'draw' ? 'cursor-crosshair' : 'cursor-text'}`}
          style={{ aspectRatio: `${W} / ${H}` }}
        />

        {/* Inline Floating Text Editor when clicking a tooth zone */}
        {pendingPin && (
          <div
            className="absolute z-10 flex items-center gap-1 rounded-xl border bg-white p-1.5 shadow-xl"
            style={{
              left: `${Math.min(72, Math.max(8, (pendingPin.x / W) * 100))}%`,
              top: `${Math.min(78, Math.max(8, (pendingPin.y / H) * 100))}%`,
              transform: 'translate(-50%, -50%)',
              borderColor: '#76ABAE',
            }}
          >
            <input
              autoFocus
              value={pinText}
              onChange={(e) => setPinText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  commitPin()
                }
                if (e.key === 'Escape') setPendingPin(null)
              }}
              placeholder={lang === 'ar' ? 'اكتب هنا (مثال: A2 شفاف)...' : 'Type note (e.g. A2)...'}
              className="w-36 bg-transparent px-2 py-1 text-xs font-semibold text-[#303841] outline-none"
            />
            <button
              type="button"
              onClick={commitPin}
              className="cursor-pointer rounded-lg bg-[#3A7578] px-2.5 py-1 text-[10px] font-bold text-white"
            >
              {lang === 'ar' ? 'تم' : 'OK'}
            </button>
          </div>
        )}
      </div>

      {/* Placed Text Badges (removable individually) */}
      {pins.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {pins.map((p) => (
            <span
              key={p.id}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-semibold"
              style={{ borderColor: p.color, color: p.color, backgroundColor: 'var(--bg-surface-2)' }}
            >
              {p.text}
              <button
                type="button"
                onClick={() => {
                  const next = pins.filter((x) => x.id !== p.id)
                  setPins(next)
                  renderCanvas(strokes, next, true)
                }}
                className="cursor-pointer opacity-70 hover:opacity-100"
              >
                <Trash size={10} />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
