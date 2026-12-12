import { describe, expect, it } from 'vitest'

import { charToPattern, patternToChar } from '../src/seeds/render-seed'
import { readerBufferText, renderReaderTeletextPage } from '../src/teletext/reader-renderer'
import {
  dataPage,
  graphicsPage,
  helpPage,
  mapPage,
  newsPage,
  subIndexPage,
  teletextContent,
  type BuilderContext,
  type ReaderTeletextPage,
} from '../src/teletext/reader-model'

const CLOCK = 'Mon 01 Jan 12:00/00'

const GOLDEN_PAGES: readonly (readonly [number, ReaderTeletextPage, string])[] = [
  [101, newsPage(), 'NEWFLASH'],
  [102, dataPage(), 'GRIDCORE SIGNAL'],
  [103, mapPage(), 'THE uCODE NETWORK'],
  [104, graphicsPage(), 'MODERN MOSAIC WORKSHOP'],
  [199, subIndexPage(), 'Main Index'],
  [888, helpPage(), 'Number keys 0-9 navigate'],
]

describe('editorial golden pages (74×25 reading register)', () => {
  it.each(GOLDEN_PAGES)(
    'renders page %i at the vault size with FASTEXT and status chrome',
    (page, content, marker) => {
      const buffer = renderReaderTeletextPage(page, content, { clock: CLOCK })
      expect(buffer).toHaveLength(25)
      expect(buffer.every((row) => row.length === 74)).toBe(true)

      const golden = readerBufferText(buffer)
      expect(golden).toContain(`P${page} uCode`)
      expect(golden).toContain(marker)
      expect(golden).toContain('Index')
      expect(golden).toContain('Knowledge')
      expect(golden).not.toContain('CEEFAX')
      expect(golden).not.toContain('undefined')
      expect(golden).not.toContain('NaN')

      // FASTEXT row tiles the full width (19/19/18/18 at 74 cols).
      const fasttext = buffer[23]
      expect(fasttext[0].bg).toBe(1)
      expect(fasttext[19].bg).toBe(2)
      expect(fasttext[38].bg).toBe(3)
      expect(fasttext[56].bg).toBe(4)
      expect(fasttext[73].bg).toBe(4)

      // Editorial compositions carry real mosaic ink inside the page.
      const hasInk = buffer.some((row) => row.some((cell) => cell.mosaic || cell.char === '█'))
      if (content.composition) expect(hasInk).toBe(true)
    },
  )

  it('is deterministic: the same page renders byte-identical text twice', () => {
    for (const [page, content] of GOLDEN_PAGES) {
      const first = readerBufferText(renderReaderTeletextPage(page, content, { clock: CLOCK }))
      const second = readerBufferText(renderReaderTeletextPage(page, content, { clock: CLOCK }))
      expect(second).toBe(first)
    }
  })

  it('renders the reading profile byte-identically to the default', () => {
    const explicit = readerBufferText(
      renderReaderTeletextPage(102, dataPage(), { profile: 'reading', clock: CLOCK }),
    )
    const implicit = readerBufferText(renderReaderTeletextPage(102, dataPage(), { clock: CLOCK }))
    expect(explicit).toBe(implicit)
  })

  it('keeps the classic MODE 7 view golden at 40×25', () => {
    const buffer = renderReaderTeletextPage(102, dataPage(), {
      profile: 'classic',
      clock: CLOCK,
    })
    expect(buffer.every((row) => row.length === 40)).toBe(true)
    expect(readerBufferText(buffer)).toContain('GRIDCORE SIGNAL')
  })
})

describe('F2 S6: full-buffer fixture goldens (74×25 + classic 40×25)', () => {
  const fixtureDoc = {
    path: 'docs/hello.md', filename: 'hello-world.md', binder: null,
    tags: ['docs'], preview: 'Preview fallback line', extension: 'md',
  }
  const fixtureLibrary = {
    id: 'documentation', label: 'Documentation', source: 'public', tag: 'docs',
    page: 200, colour: 2, docs: [fixtureDoc],
  }
  const loaded: BuilderContext = {
    vaultLibraries: [fixtureLibrary], vaultLoaded: true, vaultError: null,
    vaultDocCache: new Map([[fixtureDoc.path, 'Cached article body line one.']]),
  }
  const emptyShelf: BuilderContext = {
    vaultLibraries: [{ ...fixtureLibrary, docs: [] }], vaultLoaded: true, vaultError: null,
  }

  it('goldens the loading, error and empty-shelf index screens', () => {
    expect(readerBufferText(renderReaderTeletextPage(100, teletextContent(100, {
      vaultLibraries: [], vaultLoaded: false, vaultError: null,
    }), { clock: CLOCK }))).toMatchSnapshot('P100 loading')
    expect(readerBufferText(renderReaderTeletextPage(100, teletextContent(100, {
      vaultLibraries: [], vaultLoaded: true, vaultError: 'offline',
    }), { clock: CLOCK }))).toMatchSnapshot('P100 error')
    expect(readerBufferText(renderReaderTeletextPage(200, teletextContent(200, emptyShelf), {
      clock: CLOCK,
    }))).toMatchSnapshot('P200 empty shelf')
  })

  it('goldens the loaded index, doc list, article, NEWS, compositions, index and help', () => {
    const cases: readonly (readonly [number, BuilderContext])[] = [
      [100, loaded], [101, loaded], [102, loaded], [103, loaded], [104, loaded],
      [199, loaded], [200, loaded], [250, loaded], [888, loaded],
    ]
    for (const [page, ctx] of cases) {
      const text = readerBufferText(renderReaderTeletextPage(page, teletextContent(page, ctx), { clock: CLOCK }))
      expect(text).toMatchSnapshot(`P${page}`)
    }
  })

  it('goldens P102 at the classic 40×25 profile', () => {
    const text = readerBufferText(renderReaderTeletextPage(102, teletextContent(102, loaded), {
      profile: 'classic', clock: CLOCK,
    }))
    expect(text).toMatchSnapshot('P102 classic')
  })
})

describe('Sprint E close-out: systematic rendering verification', () => {
  const fixtureDoc = {
    path: 'docs/hello.md', filename: 'hello-world.md', binder: null,
    tags: ['docs'], preview: 'Preview fallback line', extension: 'md',
  }
  const lib200 = {
    id: 'documentation', label: 'Documentation', source: 'public', tag: 'docs',
    page: 200, colour: 2, docs: [fixtureDoc],
  }
  const lib300 = {
    id: 'knowledge', label: 'Global Knowledge', source: 'public', tag: 'gk',
    page: 300, colour: 3, docs: [fixtureDoc],
  }
  const lib400 = {
    id: 'learning', label: 'Learning', source: 'public', tag: 'learn',
    page: 400, colour: 4, docs: [fixtureDoc],
  }
  const loaded: BuilderContext = {
    vaultLibraries: [lib200, lib300, lib400], vaultLoaded: true, vaultError: null,
    vaultDocCache: new Map([[fixtureDoc.path, 'Cached article body line one.']]),
  }
  // Every fixture page the goldens cover, both profiles, plus the three
  // library shelves (colour reach) and a paged article subpage render.
  const FIXTURES: readonly (readonly [number, BuilderContext])[] = [
    [100, loaded], [101, loaded], [102, loaded], [103, loaded], [104, loaded],
    [199, loaded], [200, loaded], [250, loaded], [300, loaded], [400, loaded], [888, loaded],
  ]
  const render = (page: number, ctx: BuilderContext, profile?: 'reading' | 'classic', subpage?: number) =>
    renderReaderTeletextPage(page, teletextContent(page, ctx), { clock: CLOCK, profile, subpage })

  it('pairs every double-height top with an identical bottom below', () => {
    const buffers = [
      ...FIXTURES.map(([page, ctx]) => render(page, ctx)),
      render(102, loaded, 'classic'),
      render(250, loaded, undefined, 1),
    ]
    for (const buffer of buffers) {
      buffer.forEach((row, y) => {
        row.forEach((cell, x) => {
          if (cell.dh !== 'top') return
          const below = buffer[y + 1]?.[x]
          expect(below, `dh top at ${x},${y} has no row below`).toBeTruthy()
          expect(below!.dh).toBe('bottom')
          expect(below!.char).toBe(cell.char)
          expect(below!.fg).toBe(cell.fg)
          expect(below!.bg).toBe(cell.bg)
        })
      })
      // And no orphan bottoms: every bottom has a matching top above.
      buffer.forEach((row, y) => {
        if (y === 0) return
        row.forEach((cell, x) => {
          if (cell.dh !== 'bottom') return
          const above = buffer[y - 1][x]
          expect(above.dh).toBe('top')
          expect(above.char).toBe(cell.char)
        })
      })
    }
  })

  it('round-trips every mosaic char through charToPattern/patternToChar', () => {
    // Patterns 61/62 snap to the full block in patternToChar, so their
    // round-trip lands on 63 by design; the assertion allows exactly that.
    // Space (pattern 0) is not a mosaic cell char here.
    const expected = (pattern: number) => (pattern === 61 || pattern === 62 ? 63 : pattern)
    for (const [page, ctx] of FIXTURES) {
      const buffer = render(page, ctx)
      const classic = render(page, ctx, 'classic')
      for (const row of [...buffer, ...classic]) {
        for (const cell of row) {
          if (!cell.mosaic) continue
          const pattern = charToPattern(cell.char)
          expect(pattern, `mosaic char U+${(cell.char.codePointAt(0) ?? 0).toString(16)} on P${page}`).toBeGreaterThan(0)
          expect(expected(pattern)).toBe(pattern)
          expect(patternToChar(pattern)).toBe(cell.char)
        }
      }
    }
  })

  it('writes FASTEXT full-width on every fixture page (reading + classic)', () => {
    for (const [page, ctx] of FIXTURES) {
      const reading = render(page, ctx)
      expect(reading[23][0].bg).toBe(1)
      expect(reading[23][19].bg).toBe(2)
      expect(reading[23][38].bg).toBe(3)
      expect(reading[23][56].bg).toBe(4)
      expect(reading[23][73].bg).toBe(4)
      const classic = render(page, ctx, 'classic')
      expect(classic[23][0].bg).toBe(1)
      expect(classic[23][39].bg).toBe(4)
      expect(readerBufferText(classic)).toContain('Index')
      expect(readerBufferText(classic)).toContain('Knowledge')
    }
  })

  it('colours the separated bar and boxed-title border per library (200/300/400)', () => {
    for (const [page, colour] of [[200, 2], [300, 3], [400, 4]] as const) {
      const buffer = render(page, loaded)
      // Row 1 is the separated-graphics bar in the library colour.
      expect(buffer[1][0].fg).toBe(colour)
      expect(buffer[1][0].mosaic).toBe(true)
      expect(buffer[1][37].fg).toBe(colour)
      // Boxed-title border (rows 2/3/5) uses the same colour; title text is
      // always fg 3 and row 0 stays blue (bg 4) — the deferred tint.
      expect(buffer[3].some((c) => c.mosaic && c.fg === colour)).toBe(true)
      expect(buffer[0][0].bg).toBe(4)
    }
    // Article pages inherit their library colour too (P250 <- lib 200).
    expect(render(250, loaded)[1][0].fg).toBe(2)
  })

  it('flags the NEWFLASH banner for blink on P101 only', () => {
    const news = render(101, loaded)
    expect(news[1].every((c) => c.blink === true)).toBe(true)
    expect(readerBufferText(news)).toContain('NEWFLASH')
    for (const [page, ctx] of FIXTURES) {
      if (page === 101) continue
      expect(render(page, ctx)[1].some((c) => c.blink)).toBe(false)
    }
  })
})
