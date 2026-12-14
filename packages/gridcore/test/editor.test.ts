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
})
