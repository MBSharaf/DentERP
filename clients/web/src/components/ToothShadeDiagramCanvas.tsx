import { ArrowCounterClockwise, Check, Eraser, PencilSimple, TextT, Trash } from '@phosphor-icons/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Lang } from '../i18n/translations'

export interface ShadeStroke {
  id: string
  color: string
  width: number
  points: { x: number; y: number }[]
}

export interface ShadeTextPin {
  id: string
  x: number
  y: number
  text: string
  color: string
}

interface ParsedDiagramData {
  pins: ShadeTextPin[]
  strokes: ShadeStroke[]
}

export function parseShadeDiagramJson(json?: string | null): ParsedDiagramData {
  if (!json) return { pins: [], strokes: [] }
  try {
    const parsed = JSON.parse(json) as { pins?: ShadeTextPin[]; strokes?: ShadeStroke[] }
    const pins = Array.isArray(parsed.pins)
      ? parsed.pins.filter((p) => p && typeof p.text === 'string' && typeof p.x === 'number' && typeof p.y === 'number')
      : []
    const strokes = Array.isArray(parsed.strokes)
      ? parsed.strokes
          .filter((s) => s && Array.isArray(s.points) && s.points.length >= 2)
          .map((s, idx) => ({ ...s, id: s.id || `st-${idx}` }))
      : []
    return { pins, strokes }
  } catch {
    return { pins: [], strokes: [] }
  }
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

  const cx = W / 2
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(cx - 56, 56)
  ctx.bezierCurveTo(cx - 42, 24, cx + 42, 24, cx + 56, 56)
  ctx.bezierCurveTo(cx + 76, 108, cx + 78, 185, cx + 68, 242)
  ctx.quadraticCurveTo(cx + 62, 258, cx + 42, 258)
  ctx.lineTo(cx - 52, 258)
  ctx.quadraticCurveTo(cx - 68, 258, cx - 68, 240)
  ctx.bezierCurveTo(cx - 72, 180, cx - 72, 106, cx - 56, 56)
  ctx.closePath()

  ctx.fillStyle = 'rgba(239, 230, 206, 0.24)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(48, 56, 65, 0.30)'
  ctx.lineWidth = 1.6
  ctx.stroke()

  ctx.clip()
  ctx.setLineDash([5, 5])
  ctx.strokeStyle = 'rgba(58, 117, 120, 0.32)'
  ctx.lineWidth = 1.1

  ctx.beginPath()
  ctx.moveTo(cx - 85, 112)
  ctx.lineTo(cx + 85, 112)
  ctx.moveTo(cx - 85, 186)
  ctx.lineTo(cx + 85, 186)
  ctx.stroke()

  ctx.strokeStyle = 'rgba(58, 117, 120, 0.22)'
  ctx.beginPath()
  ctx.moveTo(cx - 24, 24)
  ctx.lineTo(cx - 24, 265)
  ctx.moveTo(cx + 24, 24)
  ctx.lineTo(cx + 24, 265)
  ctx.stroke()

  ctx.setLineDash([3, 3])
  ctx.strokeStyle = 'rgba(118, 171, 174, 0.35)'
  ctx.beginPath()
  ctx.moveTo(cx - 60, 232)
  ctx.quadraticCurveTo(cx - 32, 220, cx - 18, 234)
  ctx.quadraticCurveTo(cx, 218, cx + 18, 234)
  ctx.quadraticCurveTo(cx + 38, 222, cx + 60, 232)
  ctx.stroke()
  ctx.restore()

  ctx.setLineDash([])
  ctx.fillStyle = 'rgba(91, 101, 114, 0.72)'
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

function measurePinBox(ctx: CanvasRenderingContext2D, text: string) {
  ctx.font = '700 12px "Inter", "Noto Sans Arabic", sans-serif'
  const w = Math.max(36, ctx.measureText(text).width + 16)
  const h = 24
  return { w, h }
}

export function ToothShadeDiagramCanvas({
  lang,
  initialNotesJson,
  onChange,
}: ToothShadeDiagramCanvasProps) {
  const isAr = lang === 'ar'
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [tool, setTool] = useState<'text' | 'draw' | 'erase'>('text')
  const [color, setColor] = useState(PEN_COLORS[0].color)

  const initialParsed = parseShadeDiagramJson(initialNotesJson)
  const [strokes, setStrokes] = useState<ShadeStroke[]>(initialParsed.strokes)
  const [pins, setPins] = useState<ShadeTextPin[]>(initialParsed.pins)

  // Active editor modal/popover for creating OR editing a pin
  const [editorState, setEditorState] = useState<{
    mode: 'create' | 'edit'
    id?: string
    x: number
    y: number
    text: string
    color: string
  } | null>(null)

  const drawingRef = useRef(false)
  const erasingRef = useRef(false)
  const draggingPinRef = useRef<{ id: string; startX: number; startY: number; moved: boolean } | null>(null)
  const currentStrokeRef = useRef<ShadeStroke | null>(null)
  const editorStateRef = useRef(editorState)
  editorStateRef.current = editorState

  const renderCanvas = useCallback(
    (nextStrokes: ShadeStroke[], nextPins: ShadeTextPin[], emit = true, highlightPinId?: string) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      drawCentralIncisorWatermark(ctx, lang)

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

      for (const p of nextPins) {
        ctx.save()
        const { w, h } = measurePinBox(ctx, p.text)
        const isHighlighted = highlightPinId === p.id
        ctx.fillStyle = isHighlighted ? 'rgba(255, 245, 240, 0.96)' : 'rgba(255, 255, 255, 0.92)'
        ctx.strokeStyle = isHighlighted ? '#FF5722' : p.color
        ctx.lineWidth = isHighlighted ? 2 : 1.4
        ctx.beginPath()
        ctx.roundRect(p.x - w / 2, p.y - h / 2, w, h, 7)
        ctx.fill()
        ctx.stroke()

        ctx.fillStyle = p.color
        ctx.font = '700 12px "Inter", "Noto Sans Arabic", sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(p.text, p.x, p.y + 0.5)
        ctx.restore()
      }

      if (emit) {
        const hasContent = nextStrokes.length > 0 || nextPins.length > 0
        const dataUrl = hasContent ? canvas.toDataURL('image/png') : null
        onChange(dataUrl, hasContent ? JSON.stringify({ pins: nextPins, strokes: nextStrokes }) : '')
      }
    },
    [lang, onChange],
  )

  useEffect(() => {
    renderCanvas(strokes, pins, false, editorState?.id)
  }, [lang, renderCanvas, strokes, pins, editorState?.id])

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return {
      x: Math.max(18, Math.min(W - 18, ((e.clientX - rect.left) * W) / rect.width)),
      y: Math.max(16, Math.min(H - 16, ((e.clientY - rect.top) * H) / rect.height)),
    }
  }

  const findPinAt = (pt: { x: number; y: number }): ShadeTextPin | null => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    for (let i = pins.length - 1; i >= 0; i--) {
      const p = pins[i]
      const { w, h } = ctx ? measurePinBox(ctx, p.text) : { w: 70, h: 26 }
      const hitPad = 8
      if (Math.abs(pt.x - p.x) <= w / 2 + hitPad && Math.abs(pt.y - p.y) <= h / 2 + hitPad) {
        return p
      }
    }
    return null
  }

  const eraseAt = (pt: { x: number; y: number }) => {
    const radius = 16
    let changed = false
    const nextPins = pins.filter((p) => {
      const hit = Math.hypot(p.x - pt.x, p.y - pt.y) <= 28
      if (hit) changed = true
      return !hit
    })
    const nextStrokes = strokes.filter((s) => {
      const hit = s.points.some((sp) => Math.hypot(sp.x - pt.x, sp.y - pt.y) <= radius)
      if (hit) changed = true
      return !hit
    })
    if (changed) {
      setPins(nextPins)
      setStrokes(nextStrokes)
      renderCanvas(nextStrokes, nextPins, true)
    }
  }

  const commitEditor = (stateToCommit = editorState) => {
    if (!stateToCommit) return
    const trimmed = stateToCommit.text.trim()
    if (!trimmed) {
      // If editing an existing pin and text cleared -> delete it!
      if (stateToCommit.mode === 'edit' && stateToCommit.id) {
        const next = pins.filter((p) => p.id !== stateToCommit.id)
        setPins(next)
        renderCanvas(strokes, next, true)
      }
      setEditorState(null)
      return
    }
    if (stateToCommit.mode === 'edit' && stateToCommit.id) {
      const next = pins.map((p) =>
        p.id === stateToCommit.id ? { ...p, text: trimmed, color: stateToCommit.color } : p,
      )
      setPins(next)
      setEditorState(null)
      renderCanvas(strokes, next, true)
    } else {
      const next = [
        ...pins,
        { id: `pin-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, x: stateToCommit.x, y: stateToCommit.y, text: trimmed, color: stateToCommit.color },
      ]
      setPins(next)
      setEditorState(null)
      renderCanvas(strokes, next, true)
    }
  }

  const deletePinById = (id: string) => {
    const next = pins.filter((p) => p.id !== id)
    setPins(next)
    if (editorState?.id === id) setEditorState(null)
    renderCanvas(strokes, next, true)
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // Auto-commit any open text editor BEFORE starting a new action so text is NEVER lost!
    if (editorState) {
      commitEditor(editorState)
    }

    const pt = getCoords(e)

    if (tool === 'erase') {
      e.currentTarget.setPointerCapture(e.pointerId)
      erasingRef.current = true
      eraseAt(pt)
      return
    }

    if (tool === 'text') {
      const hitPin = findPinAt(pt)
      if (hitPin) {
        // Allow drag-to-move OR tap-to-edit on existing pin!
        e.currentTarget.setPointerCapture(e.pointerId)
        draggingPinRef.current = { id: hitPin.id, startX: pt.x, startY: pt.y, moved: false }
        return
      }
      setEditorState({ mode: 'create', x: pt.x, y: pt.y, text: '', color })
      return
    }

    e.currentTarget.setPointerCapture(e.pointerId)
    drawingRef.current = true
    currentStrokeRef.current = { id: `str-${Date.now()}`, color, width: 2.5, points: [pt] }
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCoords(e)
    if (erasingRef.current) {
      eraseAt(pt)
      return
    }
    if (draggingPinRef.current) {
      const d = draggingPinRef.current
      if (Math.hypot(pt.x - d.startX, pt.y - d.startY) > 5) {
        d.moved = true
        const nextPins = pins.map((p) => (p.id === d.id ? { ...p, x: pt.x, y: pt.y } : p))
        setPins(nextPins)
        renderCanvas(strokes, nextPins, false, d.id)
      }
      return
    }
    if (!drawingRef.current || !currentStrokeRef.current) return
    currentStrokeRef.current.points.push(pt)
    renderCanvas([...strokes, currentStrokeRef.current], pins, false)
  }

  const handlePointerUp = () => {
    if (erasingRef.current) {
      erasingRef.current = false
      return
    }
    if (draggingPinRef.current) {
      const d = draggingPinRef.current
      draggingPinRef.current = null
      if (d.moved) {
        renderCanvas(strokes, pins, true)
      } else {
        // Short tap on an existing pin -> open inline editor pre-filled to edit or delete!
        const target = pins.find((p) => p.id === d.id)
        if (target) {
          setEditorState({ mode: 'edit', id: target.id, x: target.x, y: target.y, text: target.text, color: target.color })
        }
      }
      return
    }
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

  const handleUndo = () => {
    if (tool === 'draw' && strokes.length > 0) {
      const next = strokes.slice(0, -1)
      setStrokes(next)
      renderCanvas(next, pins, true)
    } else if (pins.length > 0) {
      const next = pins.slice(0, -1)
      setPins(next)
      renderCanvas(strokes, next, true)
    } else if (strokes.length > 0) {
      const next = strokes.slice(0, -1)
      setStrokes(next)
      renderCanvas(next, pins, true)
    }
  }

  const handleClear = () => {
    setStrokes([])
    setPins([])
    setEditorState(null)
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
            {isAr
              ? 'مخطط سنة سنترال للكتابة وتوزيع الألوان (يُحفظ ويُطبع على تذكرة A5 + QR)'
              : 'Central Incisor Shade & Notes Diagram (Saved & Printed on A5 QR Ticket)'}
          </p>
          <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
            {tool === 'text'
              ? isAr
                ? 'اضغط في أي مكان للكتابة · اضغط على أي كلمة مكتوبة لتعديلها أو اسحبها لتغيير مكانها'
                : 'Tap anywhere to write · Tap any note to edit/delete or drag to move'
              : tool === 'draw'
                ? isAr
                  ? 'ارسم بالقلم مباشرة فوق مخطط السن لتوضيح المناطق والشفافية'
                  : 'Draw directly on top of the central incisor zones'
                : isAr
                  ? 'مرّر الممحاة فوق أي خط أو كتابة لمسحها فوراً'
                  : 'Swipe over any stroke or text note to erase it'}
          </p>
        </div>

        {/* Mode, Color, Undo & Clear Controls */}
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
            {isAr ? 'كتابة وتعديل' : 'Text'}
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
            {isAr ? 'رسم' : 'Draw'}
          </button>
          <button
            type="button"
            onClick={() => setTool('erase')}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition"
            style={{
              backgroundColor: tool === 'erase' ? 'var(--accent-coral)' : 'var(--bg-surface-2)',
              color: tool === 'erase' ? '#ffffff' : 'var(--ink-secondary)',
            }}
          >
            <Eraser weight="bold" size={13} />
            {isAr ? 'ممحاة' : 'Erase'}
          </button>

          <span className="mx-0.5 h-4 w-px bg-[var(--border-hairline)]" />

          {PEN_COLORS.map((c) => (
            <button
              key={c.color}
              type="button"
              title={isAr ? c.labelAr : c.labelEn}
              onClick={() => {
                setColor(c.color)
                if (editorState) setEditorState({ ...editorState, color: c.color })
              }}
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
            title={isAr ? 'تراجع خطوة' : 'Undo'}
            className="btn-surface inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-[10px] font-bold"
          >
            <ArrowCounterClockwise weight="bold" size={12} />
            <span>{isAr ? 'تراجع' : 'Undo'}</span>
          </button>
          <button
            type="button"
            onClick={handleClear}
            title={isAr ? 'مسح الرسم والكتابة بالكامل' : 'Clear All'}
            className="btn-surface inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-[10px] font-bold"
            style={{ color: 'var(--accent-coral-ink)' }}
          >
            <Trash weight="duotone" size={12} />
            <span>{isAr ? 'مسح الكل' : 'Clear'}</span>
          </button>
        </div>
      </div>

      {/* Interactive Canvas */}
      <div className="relative overflow-hidden rounded-xl border bg-white" style={{ borderColor: 'var(--border-hairline)' }}>
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`block w-full touch-none select-none ${
            tool === 'draw' ? 'cursor-crosshair' : tool === 'erase' ? 'cursor-cell' : 'cursor-text'
          }`}
          style={{ aspectRatio: `${W} / ${H}` }}
        />

        {/* Inline Floating Text Editor (Create OR Edit + Delete — auto-commits cleanly!) */}
        {editorState && (
          <div
            className="absolute z-10 flex items-center gap-1 rounded-xl border-2 bg-white p-1.5 shadow-xl"
            style={{
              left: `${Math.min(76, Math.max(24, (editorState.x / W) * 100))}%`,
              top: `${Math.min(82, Math.max(16, (editorState.y / H) * 100))}%`,
              transform: 'translate(-50%, -50%)',
              borderColor: '#3A7578',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <input
              autoFocus
              value={editorState.text}
              onChange={(e) => setEditorState({ ...editorState, text: e.target.value })}
              onBlur={() => {
                // Delay slightly so button clicks inside the popover fire first, then auto-commit outside state updater
                window.setTimeout(() => {
                  const cur = editorStateRef.current
                  if (cur) commitEditor(cur)
                }, 140)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  commitEditor(editorState)
                }
                if (e.key === 'Escape') setEditorState(null)
              }}
              placeholder={isAr ? 'اكتب هنا (مثال: A2 شفاف)...' : 'Type note (e.g. A2)...'}
              className="w-36 sm:w-44 bg-transparent px-2 py-1 text-xs font-bold text-[#303841] outline-none"
            />
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => commitEditor(editorState)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#3A7578] px-2.5 py-1 text-[10px] font-bold text-white"
            >
              <Check weight="bold" size={12} />
              {editorState.mode === 'edit' ? (isAr ? 'حفظ' : 'Save') : isAr ? 'إضافة' : 'Add'}
            </button>
            {editorState.mode === 'edit' && editorState.id && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => deletePinById(editorState.id!)}
                title={isAr ? 'حذف هذه الملاحظة' : 'Delete note'}
                className="inline-flex cursor-pointer items-center rounded-lg bg-rose-600 p-1.5 text-white"
              >
                <Trash weight="bold" size={12} />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Placed Notes List — Click to Edit OR Delete any note cleanly! */}
      {pins.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[10px] font-bold" style={{ color: 'var(--ink-muted)' }}>
            {isAr ? `الملاحظات المكتوبة على السن (${pins.length}) — اضغط تعديل أو حذف:` : `Placed Notes (${pins.length}) — Edit or Delete:`}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {pins.map((p) => (
              <span
                key={p.id}
                className="inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-bold"
                style={{ borderColor: p.color, color: p.color, backgroundColor: 'var(--bg-surface-2)' }}
              >
                <span>{p.text}</span>
                <button
                  type="button"
                  title={isAr ? 'تعديل النص' : 'Edit note'}
                  onClick={() => {
                    setTool('text')
                    setEditorState({ mode: 'edit', id: p.id, x: p.x, y: p.y, text: p.text, color: p.color })
                  }}
                  className="cursor-pointer rounded p-0.5 opacity-80 hover:bg-black/10 hover:opacity-100"
                >
                  <PencilSimple weight="bold" size={12} />
                </button>
                <button
                  type="button"
                  title={isAr ? 'حذف النص' : 'Delete note'}
                  onClick={() => deletePinById(p.id)}
                  className="cursor-pointer rounded p-0.5 text-rose-600 opacity-80 hover:bg-rose-500/15 hover:opacity-100"
                >
                  <Trash weight="bold" size={12} />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
