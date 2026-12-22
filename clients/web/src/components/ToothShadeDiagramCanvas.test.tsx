import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToothShadeDiagramCanvas } from './ToothShadeDiagramCanvas'

const CANVAS_RECT = { left: 0, top: 0, width: 440, height: 290 } as DOMRect
const TEXT_WIDTH = 20
const LEFT_SPOT = { clientX: 120, clientY: 90, pointerId: 1 }
const RIGHT_SPOT = { clientX: 300, clientY: 200, pointerId: 1 }
const INPUT_HINT = 'Type note (e.g. A2)...'

/** jsdom has no canvas, so drawing calls become no-ops and text gets a fixed width. */
function stubCanvas() {
  const context = new Proxy({} as Record<string, unknown>, {
    get: (target, key: string) => target[key] ?? (key === 'measureText' ? () => ({ width: TEXT_WIDTH }) : () => undefined),
  })
  const proto = HTMLCanvasElement.prototype
  vi.spyOn(proto, 'getContext').mockReturnValue(context as never)
  vi.spyOn(proto, 'toDataURL').mockReturnValue('data:image/png;base64,sketch')
  vi.spyOn(proto, 'getBoundingClientRect').mockReturnValue(CANVAS_RECT)
  proto.setPointerCapture = vi.fn()
}

/** Pointer down, then mouse down: a browser moves focus off the text box unless mouse down is cancelled. */
function press(target: Element, spot: typeof LEFT_SPOT = LEFT_SPOT) {
  fireEvent.pointerDown(target, spot)
  const focusMayMove = fireEvent.mouseDown(target)
  const focused = document.activeElement
  if (focusMayMove && focused instanceof HTMLElement) focused.blur()
}

function release(target: Element, spot: typeof LEFT_SPOT = LEFT_SPOT) {
  fireEvent.pointerUp(target, spot)
  fireEvent.mouseUp(target)
  fireEvent.click(target)
}

function tap(target: Element, spot?: typeof LEFT_SPOT) {
  press(target, spot)
  release(target, spot)
}

function setup() {
  const onChange = vi.fn<(image: string | null, notes: string) => void>()
  const { container } = render(<ToothShadeDiagramCanvas lang="en" onChange={onChange} />)
  const canvas = container.querySelector('canvas')
  if (!canvas) throw new Error('canvas not rendered')
  const saved = () => JSON.parse(onChange.mock.lastCall?.[1] || '{"pins":[],"strokes":[]}')
  const write = (text: string) => fireEvent.change(screen.getByPlaceholderText(INPUT_HINT), { target: { value: text } })
  return { canvas, saved, write }
}

describe('ToothShadeDiagramCanvas', () => {
  beforeEach(stubCanvas)

  it('keeps the text box focused after a tap on the tooth, and saves the note', () => {
    const { canvas, saved, write } = setup()
    tap(canvas)
    expect(screen.getByPlaceholderText(INPUT_HINT)).toHaveFocus()

    write('A2')
    fireEvent.keyDown(screen.getByPlaceholderText(INPUT_HINT), { key: 'Enter' })
    expect(saved().pins).toMatchObject([{ text: 'A2', x: LEFT_SPOT.clientX, y: LEFT_SPOT.clientY }])
  })

  it('saves the open note and starts another when a second spot is tapped', () => {
    const { canvas, saved, write } = setup()
    tap(canvas)
    write('A2')
    tap(canvas, RIGHT_SPOT)
    expect(saved().pins).toHaveLength(1)
    expect(screen.getByPlaceholderText(INPUT_HINT)).toHaveValue('')
    expect(screen.getByPlaceholderText(INPUT_HINT)).toHaveFocus()
  })

  it('saves the typed note at once when focus leaves, so a quick click on Save keeps it', () => {
    const { canvas, saved, write } = setup()
    tap(canvas)
    write('B1')
    fireEvent.blur(screen.getByPlaceholderText(INPUT_HINT))
    expect(saved().pins).toMatchObject([{ text: 'B1' }])
  })

  it('changes the colour of the note being written without closing it', () => {
    const { canvas, saved, write } = setup()
    tap(canvas)
    write('A3')
    tap(screen.getByTitle('Highlight Coral'))
    fireEvent.keyDown(screen.getByPlaceholderText(INPUT_HINT), { key: 'Enter' })
    expect(saved().pins).toMatchObject([{ text: 'A3', color: '#FF5722' }])
  })

  it('reopens a written note for editing when it is tapped', () => {
    const { canvas, saved, write } = setup()
    tap(canvas)
    write('A2')
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    tap(canvas)
    expect(screen.getByPlaceholderText(INPUT_HINT)).toHaveValue('A2')
    write('A3')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(saved().pins).toMatchObject([{ text: 'A3' }])
  })

  it('keeps written notes when a line is drawn', () => {
    const { canvas, saved, write } = setup()
    tap(canvas)
    write('A2')
    tap(screen.getByRole('button', { name: 'Draw' }))
    press(canvas)
    fireEvent.pointerMove(canvas, RIGHT_SPOT)
    release(canvas, RIGHT_SPOT)
    expect(saved().pins).toHaveLength(1)
    expect(saved().strokes).toHaveLength(1)
  })
})
