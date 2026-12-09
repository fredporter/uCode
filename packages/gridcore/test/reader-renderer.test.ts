import { describe, expect, it } from 'vitest'

import { readerBufferText, renderReaderTeletextPage } from '../src/teletext/reader-renderer'
import { dataPage, graphicsPage, mapPage } from '../src/teletext/reader-model'
import { TELETEXT_PROFILES, teletextGeometry } from '../src/teletext/page'

describe('reader page golden rendering', () => {
  it.each([
    [102, dataPage(), 'GRIDCORE SIGNAL'],
    [103, mapPage(), 'THE uCODE NETWORK'],
    [104, graphicsPage(), 'MODERN MOSAIC WORKSHOP'],
  ] as const)('renders page %i deterministically', (page, content, marker) => {
    const buffer = renderReaderTeletextPage(page, content, {
      cols: 74,
      rows: 25,
      clock: 'Mon 01 Jan 12:00/00',
    })
    const golden = readerBufferText(buffer)
    expect(golden).toContain(`P${page} uCode`)
    expect(golden).not.toContain('CEEFAX')
    expect(golden).not.toContain('BBC1')
    expect(golden).toContain(marker)
    expect(golden).toContain('Index')
    expect(buffer).toHaveLength(25)
    expect(buffer.every((row) => row.length === 74)).toBe(true)
    expect(buffer.flat().some((cell) => cell.mosaic)).toBe(true)
  })

  it('defines wide and classic profiles from one geometry source', () => {
    expect(teletextGeometry('wide')).toEqual({ profile: 'wide', cols: 80, rows: 25 })
    expect(teletextGeometry('classic')).toEqual({ profile: 'classic', cols: 40, rows: 25 })
    expect(TELETEXT_PROFILES.wide.cols).toBe(80)
    expect(TELETEXT_PROFILES.classic.cols).toBe(40)
  })

  it('renders both profiles at the correct size with derived FASTEXT segments', () => {
    const content = dataPage()

    const wide = renderReaderTeletextPage(102, content, { profile: 'wide' })
    expect(wide).toHaveLength(25)
    expect(wide.every((row) => row.length === 80)).toBe(true)

    const classic = renderReaderTeletextPage(102, content, { profile: 'classic' })
    expect(classic).toHaveLength(25)
    expect(classic.every((row) => row.length === 40)).toBe(true)

    // FASTEXT row is rows-2; four links => 80/4 = 20 wide, 40/4 = 10 classic.
    const fastTextRow = 23
    expect(wide[fastTextRow][19].bg).toBe(1)
    expect(wide[fastTextRow][20].bg).toBe(2)
    expect(classic[fastTextRow][9].bg).toBe(1)
    expect(classic[fastTextRow][10].bg).toBe(2)
  })
})
