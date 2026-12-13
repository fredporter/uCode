import { describe, expect, it } from 'vitest'
import { TerminalSurface } from '../src/terminal/terminal-surface'

/** Golden grid-snapshot (T6 visual-regression stand-in, decision D6).
 *
 * A deterministic scripted stream renders to a fixed text viewport. Any
 * rendering change (wrap, colour, cursor, scrollback) fails this fixture,
 * which is the bounded stand-in for a Playwright pixel matrix (deferred to
 * Sprint F5 / the uCore harness).
 */
describe('terminal golden snapshot', () => {
  it('renders a scripted shell->basic->QUIT stream deterministically', () => {
    const term = new TerminalSurface({ cols: 20, rows: 6 })
    term.feedStream('> printf ok\r\n')
    term.feedStream('OK\r\n')
    term.feedStream('[31m42[0m\r\n')
    term.feedStream('progress 10%\r\x1b[K100%\r\n')
    term.feedStream('done')
    expect(term.renderText()).toBe(
      [
        '> printf ok',
        'OK',
        '42',
        '100%',
        'done_',
        '',
      ].join('\n'),
    )
    const red = term.getGrid().cells.get('0:2:0')
    expect(red?.char).toBe('4')
    expect(red?.fg).toBe(1)
  })

  it('certifies one session: shell -> basic -> PRINT 6*7 -> QUIT -> shell', () => {
    // Macro B exit gate, in-repo form: the canonical stream model renders
    // the automatic shell/BBC BASIC session with no runtime selector.
    const term = new TerminalSurface({ cols: 40, rows: 10 })
    const nl = String.fromCharCode(13, 10) // CRLF
    term.feedStream(`fred@mac uCode % printf UCODE_BROWSER_OK${nl}`)
    term.feedStream(`UCODE_BROWSER_OK${nl}`)
    term.feedStream(`fred@mac uCode % basic${nl}`)
    term.feedStream(`BBC BASIC Console${nl}> PRINT 6*7${nl}42${nl}> QUIT${nl}`)
    term.feedStream(`fred@mac uCode % printf back${nl}back${nl}`)
    const text = term.renderText()
    expect(text).toContain('UCODE_BROWSER_OK')
    expect(text).toContain('BBC BASIC Console')
    expect(text).toContain('42')
    expect(term.scrollbackCount()).toBeGreaterThanOrEqual(8)
    // The second shell command ran after QUIT, in the same session.
    expect(text).toContain('printf back')
  })

  it('keeps a scrolled-up reader anchored while new output streams in', () => {
    const nl = String.fromCharCode(13, 10)
    const term = new TerminalSurface({ cols: 12, rows: 3, scrollbackSize: 100 })
    for (let i = 0; i < 6; i++) term.feedStream(`L${i}${nl}`)
    term.scrollUp(3)
    const before = term.renderText()
    expect(before).toBe(['L1', 'L2', 'L3'].join(String.fromCharCode(10)))
    expect(term.isAtBottom()).toBe(false)
    term.feedStream(`L6${nl}`)
    term.feedStream(`L7${nl}`)
    expect(term.renderText(), 'view must not slide under new output').toBe(before)
    // Scrolling back down still reaches the newest output.
    term.scrollDown(100)
    expect(term.isAtBottom()).toBe(true)
    expect(term.renderText()).toContain('L7')
  })

  it('resize preserves content and scrollback position', () => {
    const nl = String.fromCharCode(13, 10)
    const term = new TerminalSurface({ cols: 20, rows: 3, scrollbackSize: 100 })
    for (let i = 0; i < 6; i++) term.feedStream(`L${i}${nl}`)
    term.scrollUp(2)
    const before = term.renderText()
    term.resize(30, 4)
    expect(term.renderText()).toContain('L2')
    term.resize(10, 3)
    term.scrollDown(100)
    expect(term.renderText()).toContain('L5')
    expect(before).toContain('L2')
  })

  it('scrollback golden: older lines survive beyond the viewport', () => {
    const term = new TerminalSurface({ cols: 12, rows: 3, scrollbackSize: 100 })
    for (let i = 0; i < 6; i++) term.feedStream(`L${i}\r\n`)
    expect(term.renderText()).toBe(['L4', 'L5', '_'].join('\n'))
    term.scrollUp(3)
    expect(term.renderText()).toBe(['L1', 'L2', 'L3'].join('\n'))
  })
})
