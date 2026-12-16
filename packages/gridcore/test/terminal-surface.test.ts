import { describe, expect, it } from 'vitest'
import {
  DEFAULT_TERMINAL_COLS,
  DEFAULT_TERMINAL_ROWS,
  TerminalSurface,
} from '../src/terminal/terminal-surface'
import {
  TRANSPORT_DEFAULT_COLS,
  TRANSPORT_DEFAULT_ROWS,
} from '../src/terminal/terminal-transport'
import { LEGACY_TERMINAL_COLS, LEGACY_TERMINAL_ROWS, TERMINAL_COLS, TERMINAL_ROWS } from '../src/buffer/cell'

describe('TerminalSurface', () => {
  it('creates a terminal with the D3 default dimensions (48x27)', () => {
    const term = new TerminalSurface()
    expect(term.cols).toBe(48)
    expect(term.rows).toBe(27)
    expect(term.prompt).toBe('OK>')
    expect(term.getInput()).toBe('')
  })

  it('Sprint 2 T2: surface, transport, and buffer defaults agree (single source)', () => {
    expect(DEFAULT_TERMINAL_COLS).toBe(48)
    expect(DEFAULT_TERMINAL_ROWS).toBe(27)
    expect(TERMINAL_COLS).toBe(DEFAULT_TERMINAL_COLS)
    expect(TERMINAL_ROWS).toBe(DEFAULT_TERMINAL_ROWS)
    expect(TRANSPORT_DEFAULT_COLS).toBe(DEFAULT_TERMINAL_COLS)
    expect(TRANSPORT_DEFAULT_ROWS).toBe(DEFAULT_TERMINAL_ROWS)
    // The historical geometry is an explicit opt-in, not the silent default.
    expect(LEGACY_TERMINAL_COLS).toBe(80)
    expect(LEGACY_TERMINAL_ROWS).toBe(24)
    const legacy = new TerminalSurface({ cols: LEGACY_TERMINAL_COLS, rows: LEGACY_TERMINAL_ROWS })
    expect(legacy.cols).toBe(80)
    expect(legacy.rows).toBe(24)
  })

  it('creates a terminal with custom options', () => {
    const term = new TerminalSurface({ cols: 40, rows: 12, prompt: '>', historySize: 50 })
    expect(term.cols).toBe(40)
    expect(term.rows).toBe(12)
    expect(term.prompt).toBe('>')
  })

  it('throws for too few rows', () => {
    expect(() => new TerminalSurface({ rows: 1 })).toThrow()
  })

  it('produces a grid with correct dimensions', () => {
    const term = new TerminalSurface({ cols: 40, rows: 10 })
    const grid = term.getGrid()
    expect(grid.cols).toBe(40)
    expect(grid.rows).toBe(10)
    expect(grid.cells.size).toBe(400)
  })

  it('handles typed characters', () => {
    const term = new TerminalSurface({ cols: 40, rows: 5 })
    term.typeChar('H')
    term.typeChar('e')
    term.typeChar('l')
    term.typeChar('l')
    term.typeChar('o')
    expect(term.getInput()).toBe('Hello')
  })

  it('handles backspace', () => {
    const term = new TerminalSurface({ cols: 40, rows: 5 })
    term.setInput('Hello')
    term.typeBackspace()
    expect(term.getInput()).toBe('Hell')
  })

  it('ignores non-printable characters', () => {
    const term = new TerminalSurface({ cols: 40, rows: 5 })
    term.typeChar('\n')
    term.typeChar('\t')
    expect(term.getInput()).toBe('')
  })

  it('F1: stores a combined grapheme intact and backspaces a whole cluster', () => {
    const term = new TerminalSurface({ cols: 40, rows: 5 })
    term.typeChar('e\u0301') // decomposed é: one grapheme, two code units
    expect(term.getInput()).toBe('é')
    term.typeChar('👩‍💻') // ZWJ emoji: one grapheme
    expect(term.getInput()).toBe('é👩‍💻')
    term.typeBackspace()
    expect(term.getInput()).toBe('é')
    term.typeBackspace()
    expect(term.getInput()).toBe('')
  })

  it('F1: multi-cluster and named-key strings are not typed input', () => {
    const term = new TerminalSurface({ cols: 40, rows: 5 })
    term.typeChar('ab')
    term.typeChar('Enter')
    expect(term.getInput()).toBe('')
  })

  it('writes output lines', () => {
    const term = new TerminalSurface({ cols: 40, rows: 5 })
    term.writeLine('Hello, world!', 'output')
    term.writeLine('Error occurred', 'error')
    const grid = term.getGrid()
    // Grid should still have all cells
    expect(grid.cells.size).toBe(200)
  })

  it('respects output buffer limits', () => {
    const term = new TerminalSurface({ cols: 40, rows: 5 })
    // Write 20 lines, only 4 should be visible (rows-1 = 4)
    for (let i = 0; i < 20; i++) {
      term.writeLine(`Line ${i}`, 'output')
    }
    // Terminal should still work — grid intact
    const grid = term.getGrid()
    expect(grid.cells.size).toBe(200)
  })

  it('clears output', () => {
    const term = new TerminalSurface({ cols: 40, rows: 5 })
    term.writeLine('Some output', 'output')
    term.clear()
    expect(term.getInput()).toBe('')
  })

  it('clear() empties the stream viewport and scrollback (no resurrection)', () => {
    const term = new TerminalSurface({ cols: 20, rows: 5 })
    term.feedStream('HELLO STREAM\r\nWORLD\r\n')
    expect(term.renderText()).toContain('HELLO STREAM')
    term.clear()
    expect(term.renderText()).not.toContain('HELLO')
    expect(term.scrollbackCount()).toBe(1)
    term.feedStream('next\r\n')
    expect(term.renderText()).toContain('next')
    expect(term.renderText()).not.toContain('HELLO')
  })

  it('resets fully', () => {
    const term = new TerminalSurface({ cols: 40, rows: 5 })
    term.writeLine('Output', 'output')
    term.setInput('Hello')
    term.reset()
    expect(term.getInput()).toBe('')
  })

  it('offers host command completions and cycles candidates', () => {
    const term = new TerminalSurface({ cols: 40, rows: 5 })
    term.setInput('LIBRARY.')
    expect(term.getCompletions()).toEqual(['LIBRARY.LIST', 'LIBRARY.RUN'])
    expect(term.completeInput()).toBe('LIBRARY.LIST')
    expect(term.completeInput()).toBe('LIBRARY.RUN')
    expect(term.completeInput()).toBe('LIBRARY.LIST')
  })

  it('recalls command history with arrow navigation', async () => {
    const term = new TerminalSurface({ cols: 40, rows: 5 })
    term.setCommandHandler(() => '')
    term.setInput('10 PRINT 1')
    await term.submit()
    term.setInput('20 PRINT 2')
    await term.submit()

    expect(term.navigateHistory(-1)).toBe('20 PRINT 2')
    expect(term.navigateHistory(-1)).toBe('10 PRINT 1')
    expect(term.navigateHistory(1)).toBe('20 PRINT 2')
    expect(term.navigateHistory(1)).toBe('')
  })

  it('stream: CR-overwrite repaints the same line (progress bar)', () => {
    const term = new TerminalSurface({ cols: 20, rows: 5 })
    term.feedStream('10%')
    term.feedStream('\r99%')
    expect(term.renderText().split('\n')[0].startsWith('99%')).toBe(true)
  })

  it('stream: wraps instead of truncating long lines', () => {
    const term = new TerminalSurface({ cols: 5, rows: 5 })
    term.feedStream('abcdefghij')
    const text = term.renderText()
    expect(text).toContain('abcde')
    expect(text).toContain('fghij')
  })

  it('stream: retains scrollback beyond rows and scrolls the viewport', () => {
    const term = new TerminalSurface({ cols: 20, rows: 3, scrollbackSize: 100 })
    for (let i = 0; i < 10; i++) term.feedStream(`LINE${i}\r\n`)
    expect(term.scrollbackCount()).toBeGreaterThan(3)
    expect(term.renderText()).toContain('LINE9')
    term.scrollUp(5)
    expect(term.renderText()).toContain('LINE4')
    expect(term.isAtBottom()).toBe(false)
    term.scrollDown(10)
    expect(term.isAtBottom()).toBe(true)
    expect(term.renderText()).toContain('LINE9')
  })

  it('stream: CSI cursor movement and erase-to-end-of-line', () => {
    const term = new TerminalSurface({ cols: 20, rows: 5 })
    term.feedStream('HELLO WORLD\x1b[6D\x1b[K!')
    const first = term.renderText().split('\n')[0]
    expect(first.startsWith('HELLO!')).toBe(true)
  })

  it('stream: CUP homes the cursor (ESC[2;3H)', () => {
    const term = new TerminalSurface({ cols: 10, rows: 4 })
    term.feedStream('line1\r\nline2\r\nline3')
    term.feedStream('\x1b[2;3HX')
    const lines = term.renderText().split('\n')
    expect(lines[1]).toContain('liXe2')
  })

  it('stream: colour persists across chunk-split escape sequences', () => {
    const term = new TerminalSurface({ cols: 20, rows: 5 })
    term.feedStream('\x1b[3')
    term.feedStream('1mRED')
    const cell = term.getGrid().cells.get('0:0:0')
    expect(cell?.char).toBe('R')
    expect(cell?.fg).toBe(1)
  })

  it('stream: resize preserves content and clamps the cursor', () => {
    const term = new TerminalSurface({ cols: 10, rows: 4 })
    term.feedStream('HELLO')
    term.resize(5, 3)
    expect(term.cols).toBe(5)
    expect(term.rows).toBe(3)
    expect(term.getGrid().cells.size).toBe(15)
    expect(term.renderText()).toContain('HELLO')
    term.feedStream('!')
    expect(term.renderText()).toContain('!')
  })

  it('stream: VDU 17 colour and VDU 31 tab are consumed, never leaked', () => {
    const term = new TerminalSurface({ cols: 20, rows: 5 })
    term.feedStream('\x11\x81OK')
    term.feedStream('\x1f\x02\x00X')
    const text = term.renderText()
    expect(text).toContain('OK')
    expect(text).toContain('X')
    const first = term.getGrid().cells.get('0:0:0')
    expect(first?.fg).toBe(1)
  })

  it('legacy shim still works after stream feeds (typed buffer untouched)', () => {
    const term = new TerminalSurface({ cols: 40, rows: 5 })
    term.feedStream('stream output\r\n')
    term.setInput('local')
    expect(term.getInput()).toBe('local')
    term.typeBackspace()
    expect(term.getInput()).toBe('loca')
  })

  // ── CP2 (closes the Sprint 2 T3 deferral): double-width + conceal ──
  // The shared contract now carries `dw`/`concealed`; the stream applies
  // classic double-width to wide graphemes (left/right pair) and SGR 8/28
  // conceal. VDU 13/28/29 remain arity-safe skips (decision D7): nothing
  // leaks as glyphs, and window/origin semantics stay deferred.
  it('stream CP2: VDU 28 (text window) params are consumed, never leaked', () => {
    const term = new TerminalSurface({ cols: 20, rows: 5 })
    // VDU 28 <left> <right> <bottom> <top>: assign window 2..18, 0..3.
    term.feedStream('\x1c\x02\x12\x03\x00AB')
    const text = term.renderText()
    expect(text).toContain('AB')
    // The four parameter bytes (2, 18, 3, 0) must never appear as glyphs.
    expect(text).not.toContain('\x02')
    expect(text).not.toContain('\x12')
  })

  it('stream CP2: VDU 29 (text origin) params are consumed, never leaked', () => {
    const term = new TerminalSurface({ cols: 20, rows: 5 })
    // VDU 29 <x> <y>: define text origin at (4, 1) — skipped per D7.
    term.feedStream('\x1d\x04\x01IN')
    expect(term.renderText()).toContain('IN')
  })

  it('stream CP2: ASCII stays single-width (no dw flag on narrow cells)', () => {
    const term = new TerminalSurface({ cols: 20, rows: 5 })
    term.feedStream('WIDE')
    const cell = term.getGrid().cells.get('0:0:0') as unknown as Record<string, unknown>
    expect(cell.char).toBe('W')
    // Narrow clusters advance one cell and carry no dw half; the legacy
    // `doubleWidth` spelling never appears (canonical name is `dw`).
    expect(cell.dw).toBeUndefined()
    expect('doubleWidth' in cell).toBe(false)
  })

  it('stream CP2: a wide grapheme is stored as a dw left/right pair', () => {
    const term = new TerminalSurface({ cols: 20, rows: 5 })
    term.feedStream('A\u{1F600}B')
    const grid = term.getGrid()
    expect(grid.cells.get('0:0:0')?.char).toBe('A')
    expect(grid.cells.get('0:0:0')?.dw).toBeUndefined()
    expect(grid.cells.get('1:0:0')?.char).toBe('\u{1F600}')
    expect(grid.cells.get('1:0:0')?.dw).toBe('left')
    expect(grid.cells.get('2:0:0')?.char).toBe(' ')
    expect(grid.cells.get('2:0:0')?.dw).toBe('right')
    expect(grid.cells.get('3:0:0')?.char).toBe('B')
  })

  it('stream CP2: a wide grapheme at the last column wraps as a whole pair', () => {
    const term = new TerminalSurface({ cols: 4, rows: 5 })
    term.feedStream('ABC\u{1F600}D')
    const grid = term.getGrid()
    // A B C at 0-2; the emoji cannot straddle, so it wraps to row 1.
    expect(grid.cells.get('3:0:0')?.char).toBe(' ')
    expect(grid.cells.get('3:0:0')?.dw).toBeUndefined()
    expect(grid.cells.get('0:1:0')?.char).toBe('\u{1F600}')
    expect(grid.cells.get('0:1:0')?.dw).toBe('left')
    expect(grid.cells.get('1:1:0')?.dw).toBe('right')
    expect(grid.cells.get('2:1:0')?.char).toBe('D')
  })

  it('stream CP2: SGR 8 conceals and SGR 28 reveals; SGR 0 resets', () => {
    const term = new TerminalSurface({ cols: 20, rows: 5 })
    term.feedStream('\x1b[8mSECRET\x1b[28m shown\x1b[8mX\x1b[0mY')
    const grid = term.getGrid()
    for (let x = 0; x < 6; x++) expect(grid.cells.get(`${x}:0:0`)?.concealed).toBe(true)
    expect(grid.cells.get('7:0:0')?.char).toBe('s')
    expect(grid.cells.get('7:0:0')?.concealed).toBe(false)
    // 'shown' ends at 11, X at 12 concealed, reset clears conceal for Y.
    expect(grid.cells.get('12:0:0')?.char).toBe('X')
    expect(grid.cells.get('12:0:0')?.concealed).toBe(true)
    expect(grid.cells.get('13:0:0')?.char).toBe('Y')
    expect(grid.cells.get('13:0:0')?.concealed).toBe(false)
  })

  it('stream CP2: VDU 14 (page mode on) is consumed with zero params, never leaked', () => {
    const term = new TerminalSurface({ cols: 20, rows: 5 })
    term.feedStream('\x0eHELLO')
    const text = term.renderText()
    expect(text).toContain('HELLO')
    expect(text).not.toContain('\x0e')
  })

  // ── Sprint 2 T4: blink + role colours ──
  it('stream T4: SGR 5 blink reaches the grid cell; SGR 25 clears it', () => {
    const term = new TerminalSurface({ cols: 20, rows: 5 })
    term.feedStream('\x1b[5mBLINK\x1b[25m steady')
    const grid = term.getGrid()
    for (const [x, ch] of ['B', 'L', 'I', 'N', 'K'].entries()) {
      const cell = grid.cells.get(`${x}:0:0`)
      expect(cell?.char).toBe(ch)
      expect(cell?.blink).toBe(true)
    }
    // After SGR 25 the blink flag is off (cell at the space, then 's').
    expect(grid.cells.get('5:0:0')?.blink).toBe(false)
    expect(grid.cells.get('6:0:0')?.char).toBe('s')
    expect(grid.cells.get('6:0:0')?.blink).toBe(false)
  })

  it('stream T4: stream mode uses ANSI fg/bg, not legacy role colours', () => {
    const term = new TerminalSurface({ cols: 20, rows: 5 })
    // Legacy roleFg would paint 'output' cyan (6); the stream model must
    // use the SGR colour instead (31 = red 1), proving role colours are
    // confined to the legacy writeLine shim.
    term.feedStream('\x1b[31mRED STREAM\x1b[0m')
    const first = term.getGrid().cells.get('0:0:0')
    expect(first?.char).toBe('R')
    expect(first?.fg).toBe(1)
    expect(first?.fg).not.toBe(6)
  })
})