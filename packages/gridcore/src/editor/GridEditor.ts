import {
  cloneBuffer,
  createBufferCell,
  type BufferCell,
  type GridBuffer,
} from '../buffer/cell'
import { cropBuffer, overlayBuffer, resizeBuffer } from '../buffer/transform'
import { segmentGraphemes } from '../characters/grapheme'
import type { WorkCounter } from '../interaction/performance'
import { workCounterFor } from '../interaction/performance'

/** First grapheme cluster of a string ('' when empty) — ZWJ/modifier sequences stay intact. */
export function firstGrapheme(text: string): string {
  return segmentGraphemes(text)[0]?.text ?? ''
}

export interface GridSelection {
  x: number
  y: number
  w: number
  h: number
}

/**
 * Character/tile editor over a GridBuffer. Snapshot-based undo/redo restores
 * the exact previous state (rather than resetting to defaults), and selection
 * enables copy/cut/paste region operations.
 */
export class GridEditor {
  private state: GridBuffer
  private undoStack: GridBuffer[] = []
  private redoStack: GridBuffer[] = []
  private selection: GridSelection | null = null
  private clipboard: GridBuffer | null = null
  private revision = 0
  private savedRevision = 0
  private listeners: Set<() => void> = new Set()
  private strokeOpen = false
  private strokeCommitted = false

  /** Notify subscribers after a mutating operation completes. */
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn)
    return () => { this.listeners.delete(fn) }
  }

  private notify(): void {
    this.listeners.forEach(fn => fn())
  }

  constructor(initial: GridBuffer) {
    this.state = cloneBuffer(initial)
  }

  get buffer(): GridBuffer {
    return cloneBuffer(this.state)
  }

  get cols(): number {
    return this.state.length ? this.state[0].length : 0
  }

  get rows(): number {
    return this.state.length
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0
  }

  get dirty(): boolean {
    return this.revision !== this.savedRevision
  }

  get hasClipboard(): boolean {
    return this.clipboard !== null
  }

  markSaved(): void {
    this.savedRevision = this.revision
  }

  /** Apply an arbitrary buffer mutation as one undoable transaction. */
  mutate(operation: (draft: GridBuffer) => void): void {
    const draft = cloneBuffer(this.state)
    operation(draft)
    this.commit()
    this.state = draft
    this.notify()
  }

  /** Replace the document buffer as one undoable transaction. */
  replace(buffer: GridBuffer): void {
    this.commit()
    this.state = cloneBuffer(buffer)
    this.notify()
  }

  // ── cell editing ───────────────────────────────────────────────

  placeCharacter(x: number, y: number, char: string): void {
    if (!this.inBounds(x, y)) return
    this.commit()
    this.state[y][x].char = firstGrapheme(char) || ' '
    this.notify()
  }

  /**
   * Write a string left-to-right, one grapheme cluster per cell, as one undoable transaction.
   * Charges the `paintStroke` budget once per grapheme attempted (Macro D);
   * the optional trailing `counter` lets a host observe or tighten it.
   */
  placeText(x: number, y: number, text: string, fg?: number, bg?: number, counter?: WorkCounter): void {
    if (y < 0 || y >= this.rows) return
    const graphemes = segmentGraphemes(text)
    if (!graphemes.length) return
    const budget = counter ?? workCounterFor('paintStroke')
    budget.charge(graphemes.length)
    this.commit()
    graphemes.forEach((grapheme, index) => {
      const cx = x + index
      if (!this.inBounds(cx, y)) return
      const cell = this.state[y][cx]
      cell.char = grapheme.text
      if (fg !== undefined) cell.fg = fg
      if (bg !== undefined) cell.bg = bg
    })
    this.notify()
  }

  /** Draw a straight line of a patch (Bresenham) as one undoable transaction. */
  drawLine(x0: number, y0: number, x1: number, y1: number, patch: Partial<BufferCell>): void {
    this.commit()
    let [cx, cy] = [x0, y0]
    const dx = Math.abs(x1 - x0)
    const sx = x0 < x1 ? 1 : -1
    const dy = -Math.abs(y1 - y0)
    const sy = y0 < y1 ? 1 : -1
    let err = dx + dy
    for (;;) {
      if (this.inBounds(cx, cy)) this.state[cy][cx] = { ...this.state[cy][cx], ...patch }
      if (cx === x1 && cy === y1) break
      const e2 = 2 * err
      if (e2 >= dy) { err += dy; cx += sx }
      if (e2 <= dx) { err += dx; cy += sy }
    }
    this.notify()
  }

  setForeground(x: number, y: number, fg: number): void {
    if (!this.inBounds(x, y)) return
    this.commit()
    this.state[y][x].fg = fg
    this.notify()
  }

  setBackground(x: number, y: number, bg: number): void {
    if (!this.inBounds(x, y)) return
    this.commit()
    this.state[y][x].bg = bg
    this.notify()
  }

  /** Backward-compatible alias for setForeground. */
  setPixel(x: number, y: number, color: number): void {
    this.setForeground(x, y, color)
  }

  clearCell(x: number, y: number): void {
    if (!this.inBounds(x, y)) return
    this.commit()
    this.state[y][x] = createBufferCell()
    this.notify()
  }

  getCell(x: number, y: number): BufferCell | null {
    return this.inBounds(x, y) ? { ...this.state[y][x] } : null
  }

  // ── region operations ──────────────────────────────────────────

  fillRegion(x: number, y: number, w: number, h: number, patch: Partial<BufferCell>, counter?: WorkCounter): void {
    const budget = counter ?? workCounterFor('paintStroke')
    // Charge by the requested area before writing, so an oversized fill is
    // refused whole rather than half-painted. Non-positive areas are no-ops.
    if (w > 0 && h > 0) budget.charge(w * h)
    this.commit()
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const cx = x + dx
        const cy = y + dy
        if (this.inBounds(cx, cy)) this.state[cy][cx] = { ...this.state[cy][cx], ...patch }
      }
    }
    this.notify()
  }

  /** Fill an axis-aligned rectangle (the Shape tool) as one undoable transaction. */
  fillRect(x0: number, y0: number, x1: number, y1: number, patch: Partial<BufferCell>): void {
    const left = Math.min(x0, x1)
    const top = Math.min(y0, y1)
    const w = Math.abs(x1 - x0) + 1
    const h = Math.abs(y1 - y0) + 1
    this.fillRegion(left, top, w, h, patch)
  }

  /** Stroke the border of an axis-aligned rectangle as one undoable transaction. */
  drawRect(x0: number, y0: number, x1: number, y1: number, patch: Partial<BufferCell>): void {
    const left = Math.min(x0, x1)
    const top = Math.min(y0, y1)
    const right = Math.max(x0, x1)
    const bottom = Math.max(y0, y1)
    this.commit()
    for (let x = left; x <= right; x++) {
      if (this.inBounds(x, top)) this.state[top][x] = { ...this.state[top][x], ...patch }
      if (this.inBounds(x, bottom)) this.state[bottom][x] = { ...this.state[bottom][x], ...patch }
    }
    for (let y = top; y <= bottom; y++) {
      if (this.inBounds(left, y)) this.state[y][left] = { ...this.state[y][left], ...patch }
      if (this.inBounds(right, y)) this.state[y][right] = { ...this.state[y][right], ...patch }
    }
    this.notify()
  }

  /** Stamp an arbitrary buffer (e.g. a tile brush) at a position. */
  stamp(buffer: GridBuffer, x: number, y: number): void {
    this.commit()
    this.state = overlayBuffer(this.state, buffer, x, y)
    this.notify()
  }

  /**
   * Flood-fill the connected region of cells equal to the seed cell with a
   * patch (mirrors PixelEditor.floodFill). Equality is on the full cell
   * (char + fg + bg + flags), so a solid region fills as one transaction.
   */
  floodFill(x: number, y: number, patch: Partial<BufferCell>, counter?: WorkCounter): void {
    if (!this.inBounds(x, y)) return
    const seed = { ...this.state[y][x] }
    const same = (cell: BufferCell) =>
      cell.char === seed.char && cell.fg === seed.fg && cell.bg === seed.bg &&
      cell.bold === seed.bold && cell.blink === seed.blink && cell.dh === seed.dh &&
      cell.dw === seed.dw && cell.mosaic === seed.mosaic && cell.width === seed.width &&
      cell.concealed === seed.concealed
    if (same({ ...seed, ...patch })) return
    const budget = counter ?? workCounterFor('paintStroke')
    this.commit()
    const stack: [number, number][] = [[x, y]]
    const visited = new Set<string>()
    while (stack.length > 0) {
      const [cx, cy] = stack.pop()!
      const key = `${cx},${cy}`
      if (visited.has(key)) continue
      visited.add(key)
      budget.charge(1)
      if (!this.inBounds(cx, cy)) continue
      if (!same(this.state[cy][cx])) continue
      this.state[cy][cx] = { ...this.state[cy][cx], ...patch }
      stack.push([cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1])
    }
    this.notify()
  }

  /**
   * Resize the document (one undoable transaction), preserving the
   * overlapping region via resizeBuffer. Selection is clamped.
   */
  resize(cols: number, rows: number): void {
    if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 1 || rows < 1) {
      throw new Error('Grid dimensions must be positive integers')
    }
    if (cols === this.cols && rows === this.rows) return
    this.commit()
    this.state = resizeBuffer(this.state, cols, rows)
    if (this.selection) {
      this.selection = {
        x: Math.min(this.selection.x, cols - 1),
        y: Math.min(this.selection.y, rows - 1),
        w: Math.max(1, Math.min(this.selection.w, cols - this.selection.x)),
        h: Math.max(1, Math.min(this.selection.h, rows - this.selection.y)),
      }
    }
    this.notify()
  }

  // ── selection / clipboard ──────────────────────────────────────

  select(x: number, y: number, w: number, h: number): void {
    const left = Math.max(0, Math.min(this.cols - 1, x))
    const top = Math.max(0, Math.min(this.rows - 1, y))
    this.selection = {
      x: left,
      y: top,
      w: Math.max(1, Math.min(w, this.cols - left)),
      h: Math.max(1, Math.min(h, this.rows - top)),
    }
  }

  getSelection(): GridSelection | null {
    return this.selection ? { ...this.selection } : null
  }

  clearSelection(): void {
    this.selection = null
  }

  copy(): GridBuffer | null {
    if (!this.selection) return null
    this.clipboard = cropBuffer(this.state, this.selection.x, this.selection.y, this.selection.w, this.selection.h)
    return cloneBuffer(this.clipboard)
  }

  cut(): GridBuffer | null {
    const region = this.copy()
    if (region && this.selection) {
      this.fillRegion(this.selection.x, this.selection.y, this.selection.w, this.selection.h, createBufferCell())
    }
    return region
  }

  paste(x: number, y: number): void {
    if (!this.clipboard) return
    this.stamp(this.clipboard, x, y)
  }

  /**
   * Fill the current selection with a patch (one undo step; e.g. Delete with
   * Select armed), mirroring LayerComposer.clearLayerSelectionRegion's
   * createBufferCell() default. No selection is a no-op (no history).
   */
  clearSelectionRegion(patch: Partial<BufferCell> = createBufferCell()): boolean {
    if (!this.selection) return false
    const { x, y, w, h } = this.selection
    this.fillRegion(x, y, w, h, patch)
    return true
  }

  /**
   * Move the selection by (dx, dy), clamped so the rect stays fully in
   * bounds (PixelEditor.moveSelection parity): crop the selection, clear
   * the source rect, write every cropped cell at the target — including
   * transparent (' ', bg 0) cells, which overlayBuffer/paste would skip —
   * then follow with the selection. One commit/undo step; no selection,
   * a zero delta, or a target clamped back to the origin is a no-op
   * (no history, no dirty). The internal clipboard is left untouched,
   * unlike cut().
   */
  moveSelection(dx: number, dy: number): void {
    if (!this.selection || (dx === 0 && dy === 0)) return
    const { x, y, w, h } = this.selection
    const targetX = Math.max(0, Math.min(this.cols - w, x + dx))
    const targetY = Math.max(0, Math.min(this.rows - h, y + dy))
    if (targetX === x && targetY === y) return
    const region = cropBuffer(this.state, x, y, w, h)
    this.commit()
    for (let row = 0; row < h; row++) {
      for (let col = 0; col < w; col++) {
        this.state[y + row][x + col] = createBufferCell()
      }
    }
    for (let row = 0; row < h; row++) {
      for (let col = 0; col < w; col++) {
        this.state[targetY + row][targetX + col] = { ...region[row][col] }
      }
    }
    this.selection = { x: targetX, y: targetY, w, h }
    this.notify()
  }

  // ── history ────────────────────────────────────────────────────

  undo(): void {
    const prev = this.undoStack.pop()
    if (!prev) return
    this.redoStack.push(cloneBuffer(this.state))
    this.state = prev
    this.revision--
    this.notify()
  }

  redo(): void {
    const next = this.redoStack.pop()
    if (!next) return
    this.undoStack.push(cloneBuffer(this.state))
    this.state = next
    this.revision++
    this.notify()
  }

  // ── internal ───────────────────────────────────────────────────

  /**
   * Snapshot the pre-mutation state as one undo step. Inside a stroke
   * (beginStroke/endStroke) only the first commit snapshots, so a drag
   * draws as a single undo step; revision/dirty arithmetic is unchanged.
   */
  private commit(): void {
    if (this.strokeOpen && this.strokeCommitted) return
    this.undoStack.push(cloneBuffer(this.state))
    if (this.undoStack.length > 100) this.undoStack.shift()
    this.redoStack = []
    this.revision++
    this.strokeCommitted = true
  }

  /** Open a stroke: coalesce every commit until endStroke into one undo step. */
  beginStroke(): void {
    if (this.strokeOpen) return
    this.strokeOpen = true
    this.strokeCommitted = false
  }

  endStroke(): void {
    this.strokeOpen = false
    this.strokeCommitted = false
  }

  private inBounds(x: number, y: number): boolean {
    return y >= 0 && y < this.state.length && x >= 0 && x < this.state[y].length
  }
}
