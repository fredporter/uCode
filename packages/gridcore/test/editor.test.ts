import { describe, expect, it } from 'vitest'
import { createBuffer, createBufferCell } from '../src/buffer/cell'
import { GridEditor } from '../src/editor/GridEditor'

describe('GridEditor', () => {
  it('commits an arbitrary multi-cell mutation as one undoable transaction', () => {
    const editor = new GridEditor(createBuffer(3, 2))
    editor.mutate((draft) => {
      draft[0][0].char = 'A'
      draft[1][2].char = 'B'
    })
    expect(editor.canUndo).toBe(true)
    expect(editor.dirty).toBe(true)
    expect(editor.buffer[1][2].char).toBe('B')
    editor.undo()
    expect(editor.buffer[0][0].char).toBe(' ')
    expect(editor.canRedo).toBe(true)
    expect(editor.dirty).toBe(false)
  })

  it('places characters with correct undo/redo', () => {
    const e = new GridEditor(createBuffer(4, 2))
    e.placeCharacter(1, 0, 'A')
    expect(e.buffer[0][1].char).toBe('A')

    e.undo()
    expect(e.buffer[0][1].char).toBe(' ')

    e.redo()
    expect(e.buffer[0][1].char).toBe('A')
  })

  it('restores the previous value on undo (not a default)', () => {
    const buf = createBuffer(4, 2)
    buf[0][0] = createBufferCell('Z', 3, 1)
    const e = new GridEditor(buf)

    e.placeCharacter(0, 0, 'B')
    expect(e.buffer[0][0].char).toBe('B')

    e.undo()
    expect(e.buffer[0][0].char).toBe('Z')
  })

  it('fills a region and undoes', () => {
    const e = new GridEditor(createBuffer(4, 3))
    e.fillRegion(1, 1, 2, 2, { char: '#', fg: 2 })
    expect(e.buffer[1][1].char).toBe('#')
    expect(e.buffer[2][2].char).toBe('#')
    expect(e.buffer[0][0].char).toBe(' ')

    e.undo()
    expect(e.buffer[1][1].char).toBe(' ')
  })

  it('stores full grapheme sequences instead of truncating to one code unit', () => {
    const e = new GridEditor(createBuffer(4, 2))
    e.placeCharacter(0, 0, '👩‍💻')
    expect(e.buffer[0][0].char).toBe('👩‍💻')
    e.placeCharacter(1, 0, '👍🏽')
    expect(e.buffer[0][1].char).toBe('👍🏽')
    e.placeCharacter(2, 0, 'AB')
    expect(e.buffer[0][2].char).toBe('A')
    e.placeCharacter(3, 0, '')
    expect(e.buffer[0][3].char).toBe(' ')
  })

  it('writes text one grapheme per cell and draws lines as single transactions', () => {
    const e = new GridEditor(createBuffer(6, 3))
    e.placeText(0, 0, 'A👍🏽B')
    expect(e.buffer[0][0].char).toBe('A')
    expect(e.buffer[0][1].char).toBe('👍🏽')
    expect(e.buffer[0][2].char).toBe('B')
    e.undo()
    expect(e.buffer[0][0].char).toBe(' ')

    e.drawLine(0, 1, 2, 1, { char: '─', fg: 3 })
    expect(e.buffer[1][0].char).toBe('─')
    expect(e.buffer[1][1].char).toBe('─')
    expect(e.buffer[1][2].char).toBe('─')
    e.undo()
    expect(e.buffer[1][1].char).toBe(' ')
  })

  it('coalesces a drag stroke into one undo step', () => {
    const e = new GridEditor(createBuffer(5, 2))
    e.beginStroke()
    e.placeCharacter(0, 0, 'A')
    e.placeCharacter(1, 0, 'B')
    e.clearCell(1, 0)
    e.placeCharacter(2, 0, 'C')
    e.endStroke()
    expect(e.buffer[0][0].char).toBe('A')
    expect(e.buffer[0][2].char).toBe('C')
    e.undo()
    expect(e.buffer[0][0].char).toBe(' ')
    expect(e.buffer[0][2].char).toBe(' ')
    expect(e.dirty).toBe(false)
    e.redo()
    expect(e.buffer[0][2].char).toBe('C')
  })

  it('flood-fills a connected region as one transaction', () => {
    const e = new GridEditor(createBuffer(4, 3))
    e.placeCharacter(1, 1, 'X')
    e.floodFill(0, 0, { char: '#', fg: 2, bg: 1 })
    expect(e.buffer[0][0].char).toBe('#')
    expect(e.buffer[0][3].char).toBe('#')
    expect(e.buffer[2][3]).toMatchObject({ char: '#', fg: 2, bg: 1 })
    expect(e.buffer[1][1].char).toBe('X')
    // Filling with the seed's own values is a no-op (no undo step).
    e.floodFill(1, 1, { char: 'X' })
    e.undo()
    expect(e.buffer[0][0].char).toBe(' ')
    expect(e.buffer[1][1].char).toBe('X')
    e.floodFill(-1, 0, { char: '#' })
    expect(e.buffer[0][0].char).toBe(' ')
  })

  it('resizes preserving overlap, clamp-selection and undo', () => {
    const e = new GridEditor(createBuffer(4, 2))
    e.placeCharacter(0, 0, 'A')
    e.placeCharacter(3, 1, 'B')
    e.select(3, 1, 1, 1)
    e.resize(2, 1)
    expect(e.cols).toBe(2)
    expect(e.rows).toBe(1)
    expect(e.buffer[0][0].char).toBe('A')
    expect(e.getSelection()).toEqual({ x: 1, y: 0, w: 1, h: 1 })
    e.undo()
    expect(e.cols).toBe(4)
    expect(e.buffer[1][3].char).toBe('B')
    e.resize(6, 3)
    expect(e.cols).toBe(6)
    expect(e.buffer[0][0].char).toBe('A')
    expect(e.buffer[1][3].char).toBe('B')
    expect(e.buffer[2][5].char).toBe(' ')
    expect(() => e.resize(0, 3)).toThrow('positive integers')
    expect(() => e.resize(2.5, 3)).toThrow('positive integers')
  })

  it('fills and strokes rectangles as single transactions (F3 Shape tool)', () => {
    const e = new GridEditor(createBuffer(5, 4))
    e.fillRect(3, 2, 1, 1, { char: '#', fg: 2 })
    expect(e.buffer[1][1].char).toBe('#')
    expect(e.buffer[2][3].char).toBe('#')
    expect(e.buffer[0][0].char).toBe(' ')
    expect(e.buffer[3][4].char).toBe(' ')
    e.undo()
    expect(e.buffer[1][1].char).toBe(' ')
    e.drawRect(1, 1, 3, 3, { char: '─', fg: 3 })
    expect(e.buffer[1][2].char).toBe('─')
    expect(e.buffer[3][2].char).toBe('─')
    expect(e.buffer[2][1].char).toBe('─')
    expect(e.buffer[2][2].char).toBe(' ')
    e.undo()
    expect(e.buffer[1][2].char).toBe(' ')
  })

  it('clamps selections to the buffer', () => {
    const e = new GridEditor(createBuffer(5, 3))
    e.select(-2, -1, 10, 10)
    expect(e.getSelection()).toEqual({ x: 0, y: 0, w: 5, h: 3 })
    e.select(4, 2, 4, 4)
    expect(e.getSelection()).toEqual({ x: 4, y: 2, w: 1, h: 1 })
  })

  it('selects, copies, cuts, and pastes', () => {
    const buf = createBuffer(5, 3)
    buf[0][0] = createBufferCell('A')
    buf[0][1] = createBufferCell('B')
    const e = new GridEditor(buf)

    e.select(0, 0, 2, 1)
    const copied = e.copy()
    expect(copied![0][0].char).toBe('A')
    expect(copied![0][1].char).toBe('B')

    e.paste(3, 2)
    expect(e.buffer[2][3].char).toBe('A')
    expect(e.buffer[2][4].char).toBe('B')

    e.undo()
    expect(e.buffer[2][3].char).toBe(' ')

    e.cut()
    expect(e.buffer[0][0].char).toBe(' ')
    expect(e.buffer[0][1].char).toBe(' ')
  })

  it('moves a selection as one undo step, transparent cells included (Pixel parity)', () => {
    const buf = createBuffer(6, 4)
    buf[0][0] = createBufferCell('A', 2, 1)
    buf[0][1] = createBufferCell('B', 3, 0)
    // A transparent cell (space, bg 0) inside the selection: paste/stamp
    // would skip it (overlayBuffer rule); a move must carry it exactly.
    buf[1][0] = createBufferCell(' ', 7, 0)
    buf[1][1] = createBufferCell('C', 4, 2)
    // Destination cell under the transparent slot must be erased by the move.
    buf[2][3] = createBufferCell('Z', 5, 6)
    const e = new GridEditor(buf)
    e.select(0, 0, 2, 2)
    e.moveSelection(3, 2)
    expect(e.getSelection()).toEqual({ x: 3, y: 2, w: 2, h: 2 })
    expect(e.buffer[0][0].char).toBe(' ')
    expect(e.buffer[0][1].char).toBe(' ')
    expect(e.buffer[1][0].char).toBe(' ')
    expect(e.buffer[1][1].char).toBe(' ')
    expect(e.buffer[2][3]).toMatchObject({ char: 'A', fg: 2, bg: 1 })
    expect(e.buffer[2][4]).toMatchObject({ char: 'B', fg: 3, bg: 0 })
    expect(e.buffer[3][3]).toMatchObject({ char: ' ', fg: 7, bg: 0 })
    expect(e.buffer[3][4]).toMatchObject({ char: 'C', fg: 4, bg: 2 })
    expect(e.hasClipboard).toBe(false)
    expect(e.dirty).toBe(true)
    // One undo restores the source and the destination exactly.
    e.undo()
    expect(e.buffer[0][0].char).toBe('A')
    expect(e.buffer[3][4].char).toBe(' ')
    expect(e.buffer[2][3]).toMatchObject({ char: 'Z', fg: 5, bg: 6 })
    expect(e.dirty).toBe(false)
    // Redo replays the move (selection follows the buffer again).
    e.redo()
    expect(e.buffer[2][3].char).toBe('A')
    // Selection is not part of the snapshot: undoing a move does not drag
    // it back (same as PixelEditor); it stays at the moved rect.
    expect(e.getSelection()).toEqual({ x: 3, y: 2, w: 2, h: 2 })
  })

  it('moves are no-ops (no undo step) with no selection, zero delta, or clamped-to-origin target', () => {
    const e = new GridEditor(createBuffer(5, 3))
    e.placeCharacter(0, 0, 'A')
    e.moveSelection(1, 1)
    e.undo()
    expect(e.buffer[0][0].char).toBe(' ')
    expect(e.canUndo).toBe(false)

    e.placeCharacter(0, 0, 'A')
    e.markSaved()
    e.select(0, 0, 2, 1)
    e.moveSelection(0, 0)
    expect(e.dirty).toBe(false)
    // Clamped back to the origin: still no new history, so undo reaches
    // straight past the saved placement to the blank document.
    e.moveSelection(-5, -5)
    expect(e.dirty).toBe(false)
    e.undo()
    expect(e.buffer[0][0].char).toBe(' ')
    expect(e.canUndo).toBe(false)
  })

  it('clamps a move so the selection rect stays fully in bounds (Pixel parity)', () => {
    const buf = createBuffer(5, 3)
    buf[0][0] = createBufferCell('A')
    buf[0][1] = createBufferCell('B')
    const e = new GridEditor(buf)
    e.select(0, 0, 2, 1)
    e.moveSelection(99, 99)
    expect(e.getSelection()).toEqual({ x: 3, y: 2, w: 2, h: 1 })
    expect(e.buffer[2][3].char).toBe('A')
    expect(e.buffer[2][4].char).toBe('B')
    e.moveSelection(-99, -99)
    expect(e.getSelection()).toEqual({ x: 0, y: 0, w: 2, h: 1 })
    expect(e.buffer[0][0].char).toBe('A')
  })

  it('clears the selection region with the default blank cell (Delete-with-Select model)', () => {
    const buf = createBuffer(5, 3)
    buf[1][1] = createBufferCell('A', 2, 1)
    buf[1][2] = createBufferCell('B', 3, 4, true)
    const e = new GridEditor(buf)
    expect(e.clearSelectionRegion()).toBe(false)
    expect(e.canUndo).toBe(false)
    e.select(1, 1, 2, 1)
    expect(e.clearSelectionRegion()).toBe(true)
    expect(e.buffer[1][1]).toEqual(createBufferCell())
    expect(e.buffer[1][2]).toEqual(createBufferCell())
    expect(e.dirty).toBe(true)
    e.undo()
    expect(e.buffer[1][1]).toMatchObject({ char: 'A', fg: 2, bg: 1 })
    e.redo()
    expect(e.buffer[1][2].char).toBe(' ')
    // An explicit patch still applies (LayerComposer.fillLayerRegion parity).
    e.clearSelectionRegion({ char: '.', fg: 6 })
    expect(e.buffer[1][1]).toMatchObject({ char: '.', fg: 6 })
  })

  it('stamps a tile brush (overlayBuffer skip rule) as one undo step (Sprint 5 tile-brush proof)', () => {
    const e = new GridEditor(createBuffer(5, 4))
    e.placeCharacter(1, 2, 'X')
    // 2×2 tile (top-left at (1,1)): 'A', 'B' / transparent, 'C'. The
    // transparent {' ', bg: 0} cell is skipped by overlayBuffer, so the
    // destination 'X' underneath survives; opaque cells overwrite fully.
    const tile: ReturnType<typeof createBuffer> = [
      [createBufferCell('A', 2, 1), createBufferCell('B', 3, 0)],
      [createBufferCell(' ', 7, 0), createBufferCell('C', 4, 2)],
    ]
    e.stamp(tile, 1, 1)
    expect(e.buffer[1][1]).toMatchObject({ char: 'A', fg: 2, bg: 1 })
    expect(e.buffer[1][2]).toMatchObject({ char: 'B', fg: 3, bg: 0 })
    expect(e.buffer[2][1].char).toBe('X')
    expect(e.buffer[2][2]).toMatchObject({ char: 'C', fg: 4, bg: 2 })
    expect(e.buffer[0][0].char).toBe(' ')
    e.undo()
    expect(e.buffer[1][1].char).toBe(' ')
    expect(e.buffer[2][1].char).toBe('X')
    expect(e.buffer[2][2].char).toBe(' ')
    e.redo()
    expect(e.buffer[1][1].char).toBe('A')
    // The tile buffer passed in is not mutated or aliased by the stamp.
    expect(tile[1][0]).toMatchObject({ char: ' ', fg: 7, bg: 0 })
    // A space with a non-zero bg is opaque, and off-edge cells clip.
    e.stamp([[createBufferCell(' ', 7, 5)]], 0, 3)
    expect(e.buffer[3][0]).toMatchObject({ char: ' ', fg: 7, bg: 5 })
    e.stamp(tile, 4, 3)
    expect(e.buffer[3][4].char).toBe('A')
  })
})
