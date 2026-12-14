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

  // ── Sprint 2 T3 probe: double-width/height deferred (operator Q2) ──
  // There is no `dw` field on the shared cell contract and VDU 13/28/29 are
  // arity-safe skips (decision D7), so these pin the current semantics:
  // nothing leaks as glyphs, nothing silently claims dw/dh rendering.
  it('stream T3 probe: VDU 28 (text window) params are consumed, never leaked', () => {
    const term = new TerminalSurface({ cols: 20, rows: 5 })
    // VDU 28 <left> <right> <bottom> <top>: assign window 2..18, 0..3.
    term.feedStream('\x1c\x02\x12\x03\x00AB')
    const text = term.renderText()
    expect(text).toContain('AB')
    // The four parameter bytes (2, 18, 3, 0) must never appear as glyphs.
    expect(text).not.toContain('\x02')
    expect(text).not.toContain('\x12')
  })

  it('stream T3 probe: VDU 29 (text origin) params are consumed, never leaked', () => {
    const term = new TerminalSurface({ cols: 20, rows: 5 })
    // VDU 29 <x> <y>: define text origin at (4, 1) — skipped per D7.
    term.feedStream('\x1d\x04\x01IN')
    expect(term.renderText()).toContain('IN')
  })

  it('stream T3 probe: no dw field is carried on stream cells', () => {
    const term = new TerminalSurface({ cols: 20, rows: 5 })
    term.feedStream('WIDE')
    const cell = term.getGrid().cells.get('0:0:0') as unknown as Record<string, unknown>
    expect(cell.char).toBe('W')
    // The canonical contract names are blink/dh (crosswalk); dw is absent.
    expect('dw' in cell).toBe(false)
    expect('doubleWidth' in cell).toBe(false)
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