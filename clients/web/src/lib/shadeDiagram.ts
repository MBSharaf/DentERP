// The shade diagram's saved strokes and text pins.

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
