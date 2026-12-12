import { describe, expect, it } from 'vitest'

import { readerBufferText, renderReaderTeletextPage } from '../src/teletext/reader-renderer'
import { dataPage, graphicsPage, mapPage, type ReaderTeletextPage } from '../src/teletext/reader-model'
import {
  DEFAULT_TELETEXT_PROFILE,
  TELETEXT_PROFILES,
  fasttextSegments,
  teletextGeometry,
} from '../src/teletext/page'

describe('reader page golden rendering', () => {
  it.each([
    [102, dataPage(), 'GRIDCORE SIGNAL'],
    [103, mapPage(), 'THE uCODE NETWORK'],
    [104, graphicsPage(), 'MODERN MOSAIC WORKSHOP'],
  ] as const)('renders page %i deterministically', (page: number, content: ReaderTeletextPage, marker: string) => {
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

  it('defaults to the 74×25 reading register with 16:9 dot tiling', () => {
    expect(DEFAULT_TELETEXT_PROFILE).toBe('reading')
    expect(teletextGeometry('reading')).toEqual({ profile: 'reading', cols: 74, rows: 25 })
    const geometry = teletextGeometry('reading')
    expect(geometry.cols * 3).toBe(222)
    expect(geometry.rows * 5).toBe(125)
    expect(Math.abs(222 / 125 - 16 / 9)).toBeLessThan(0.01)

    const buffer = renderReaderTeletextPage(102, dataPage())
    expect(buffer).toHaveLength(25)
    expect(buffer.every((row) => row.length === 74)).toBe(true)
  })

  it('tiles FASTEXT stripes across the whole row at every profile', () => {
    expect(fasttextSegments(74, 4).map((segment) => segment.width)).toEqual([19, 19, 18, 18])
    expect(fasttextSegments(74, 4).at(-1)).toEqual({ start: 56, width: 18 })
    expect(fasttextSegments(80, 4).map((segment) => segment.width)).toEqual([20, 20, 20, 20])
    expect(fasttextSegments(40, 4).map((segment) => segment.width)).toEqual([10, 10, 10, 10])

    const buffer = renderReaderTeletextPage(102, dataPage())
    const fasttextRow = buffer[23]
    expect(fasttextRow[18].bg).toBe(1)
    expect(fasttextRow[19].bg).toBe(2)
    expect(fasttextRow[73].bg).toBe(4)
    expect(fasttextRow[73].char).toBe(' ')
  })

  it('renders the reading profile explicitly at the vault size', () => {
    const buffer = renderReaderTeletextPage(104, graphicsPage(), { profile: 'reading' })
    expect(buffer.every((row) => row.length === 74)).toBe(true)
    expect(readerBufferText(buffer)).toContain('MODERN MOSAIC WORKSHOP')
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

  it('keeps the editorial illustration inside both profiles without clipping', () => {
    for (const content of [dataPage(), mapPage(), graphicsPage()]) {
      for (const profile of ['reading', 'wide', 'classic'] as const) {
        const buffer = renderReaderTeletextPage(104, content, { profile })
        const cols = buffer[0].length

        // Illustration lives in the text/panel rows (below the title, above FASTEXT).
        let drawn = false
        let rightmost = -1
        for (let y = 6; y < buffer.length - 2; y++) {
          for (let x = 0; x < cols; x++) {
            const cell = buffer[y][x]
            if (cell.mosaic || cell.char === '█') {
              drawn = true
              rightmost = Math.max(rightmost, x)
            }
          }
        }
        expect(drawn).toBe(true)
        expect(rightmost).toBeGreaterThanOrEqual(0)
        expect(rightmost).toBeLessThan(cols)
      }
    }
  })
})
