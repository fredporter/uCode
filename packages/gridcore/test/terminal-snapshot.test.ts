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

  it('scrollback golden: older lines survive beyond the viewport', () => {
    const term = new TerminalSurface({ cols: 12, rows: 3, scrollbackSize: 100 })
    for (let i = 0; i < 6; i++) term.feedStream(`L${i}\r\n`)
    expect(term.renderText()).toBe(['L4', 'L5', '_'].join('\n'))
    term.scrollUp(3)
    expect(term.renderText()).toBe(['L1', 'L2', 'L3'].join('\n'))
  })
})
