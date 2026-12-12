import { describe, expect, it } from 'vitest'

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
