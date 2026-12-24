import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { TeletextSurface } from '../src/teletext/teletext-surface'
import { TeletextPageProvider } from '../src/teletext/page-provider'
import {
  AfterHoursProvider,
  composePageLoaders,
  loadAfterHoursEdition,
  overlappingPages,
  type AfterHoursEdition,
  type AfterHoursManifest,
} from '../src/teletext/after-hours'

const root = new URL('../../../library/teletext/after-hours/', import.meta.url)
const manifest = JSON.parse(readFileSync(new URL('manifest.json', root), 'utf8')) as AfterHoursManifest
const editions = manifest.pages.map(
  (entry) => JSON.parse(readFileSync(new URL(entry.file, root), 'utf8')) as AfterHoursEdition,
)
const provider = new AfterHoursProvider(editions)

function rowText(surface: TeletextSurface, y: number, cols = 80): string {
  const grid = surface.getGrid()
  let text = ''
  for (let x = 0; x < cols; x++) {
    text += grid.cells.get(`${x}:${y}:0`)?.char ?? ' '
  }
  return text
}

describe('After Hours edition artifacts', () => {
  it('ships the six reviewed pages the manifest names', () => {
    expect(manifest.schema).toBe('ucode.teletext.edition/1')
    expect(manifest.engine.repository).toBe('uCodePlus')
    expect(manifest.engine.revision).not.toBe('')
    expect(manifest.columns).toBe(80)
    expect(manifest.rows).toBe(24)
    expect(manifest.page_base).toBe(700)
    expect(manifest.pages.map((entry) => entry.page)).toEqual([700, 701, 702, 703, 704, 705])
    expect(manifest.pages.map((entry) => entry.authored_page)).toEqual([300, 301, 302, 303, 304, 305])
  })

  it('records the page numbers the export rewrote inside the artwork', () => {
    // P300 lists its five pages twice; P305 names its return page in the master subject
    // and again in its composed decoder subject, so it rewrites one more field than a page
    // that only carries a masthead.
    expect(manifest.pages[0].renumbered_text).toBe(12)
    expect(manifest.pages[5].renumbered_text).toBe(4)
    expect(manifest.pages[1].renumbered_text).toBe(2)
  })

  it('keeps each page at 80 × 24 with the three reviewable layers', () => {
    for (const edition of editions) {
      expect(edition.columns).toBe(80)
      expect(edition.rows).toBe(24)
      expect(edition.mosaic).toEqual({ columns: 2, rows: 3 })
      expect(edition.layers.map((layer) => layer.id)).toEqual(['header', 'scene', 'subject'])
    }
  })
})

describe('AfterHoursProvider', () => {
  it('serves every exported page as 24 rows of 80 characters', () => {
    for (const page of provider.pageNumbers) {
      const resolved = provider.resolvePage(page)
      expect(resolved.page).toBe(page)
      expect(resolved.content).toHaveLength(24)
      for (const row of resolved.content) expect([...row]).toHaveLength(80)
      expect(resolved.flags).toEqual({ ownHeader: true, chrome: false })
    }
  })

  it('takes the title and clock from the page masthead', () => {
    const page = provider.resolvePage(703)
    expect(page.title).toBe('NIGHT SHIFT')
    expect(page.date).toBe('SAT 00:13/08')
    expect(page.header).toContain('P703')
  })

  it('links the index fastext to the first four pages and every page back to the index', () => {
    // Four FASTEXT keys only: P705 is listed in the index body and
    // reached by page entry, not by a second red link.
    const index = provider.resolvePage(provider.indexPage)
    expect(index.fasttext.map((link) => link.page)).toEqual([701, 702, 703, 704])
    expect(index.fasttext.map((link) => link.color)).toEqual([
      'red',
      'green',
      'yellow',
      'cyan',
    ])
    expect(provider.resolvePage(702).fasttext).toEqual([
      { color: 'cyan', label: 'INDEX', page: 700 },
    ])
  })

  it('names its own numbers inside the artwork', () => {
    // The index lists the pages it serves and P305 links back to the index.
    expect(provider.resolvePage(700).content.join('\n')).toContain('701')
    expect(provider.resolvePage(700).content.join('\n')).not.toContain('301  FREE FLIGHT')
    expect(provider.resolvePage(705).content.join('\n')).toContain('P700')
    expect(provider.resolvePage(705).content.join('\n')).not.toContain('P300')
  })

  it('refuses a page it does not serve', () => {
    expect(provider.ownsPage(199)).toBe(false)
    expect(() => provider.resolvePage(199)).toThrow(/no page 199/)
  })

  it('rejects a duplicate page in the set', () => {
    expect(() => new AfterHoursProvider([editions[0], editions[0]])).toThrow(/declared twice/)
  })
})

describe('After Hours in the Reader', () => {
  it('gives an art page all 24 rows instead of the reader chrome', async () => {
    const surface = new TeletextSurface({ cols: 80 })
    surface.setPageLoader(provider.createPageLoader())
    await surface.loadPage(703)

    const page = provider.resolvePage(703)
    // Row 1 is the page's own masthead, not a reader header bar.
    expect(rowText(surface, 0)).toContain('P703')
    expect(rowText(surface, 0).trimEnd()).toBe(page.content[0].trimEnd())
    // The last row is the artwork's bottom border, not a status line.
    expect(rowText(surface, 23)).toBe(page.content[23])
  })

  it('keeps page-number navigation and back navigation working', async () => {
    const surface = new TeletextSurface({ cols: 80 })
    surface.setPageLoader(provider.createPageLoader())

    await surface.navigateTo(701)
    await surface.navigateTo(702)
    expect(surface.getCurrentPageNumber()).toBe(702)

    await surface.goBack()
    expect(surface.getCurrentPageNumber()).toBe(701)
  })
})

describe('page numbering', () => {
  /** Numbers the course catalogue already answers to, probed rather than assumed. */
  function coursePages(): number[] {
    const courseCatalogue = new TeletextPageProvider()
    const theirs: number[] = []
    for (let page = 300; page <= 310; page++) {
      try {
        courseCatalogue.resolvePage(page)
        theirs.push(page)
      } catch {
        // page not served by the course catalogue
      }
    }
    return theirs
  }

  it('would have collided at the authored numbers', () => {
    expect(overlappingPages([300, 301, 302, 303, 304, 305], coursePages())).toEqual([
      300, 301, 302, 303, 304, 305,
    ])
  })

  it('does not collide at the exported base', () => {
    expect(overlappingPages(provider.pageNumbers, coursePages())).toEqual([])
  })
})

describe('mounting elsewhere', () => {
  const mounted = new AfterHoursProvider(editions, { firstPage: 900 })

  it('shifts every served number', () => {
    expect(mounted.indexPage).toBe(900)
    expect(mounted.pageNumbers).toEqual([900, 901, 902, 903, 904, 905])
    expect(mounted.ownsPage(700)).toBe(false)
    expect(() => mounted.resolvePage(700)).toThrow(/no page 700/)
  })

  it('renumbers the masthead and leaves the artwork alone', () => {
    for (const page of mounted.pageNumbers) {
      const { content } = mounted.resolvePage(page)
      expect([...content[0]]).toHaveLength(80)
      expect(content[0].slice(0, 4)).toBe(`P${page}`)
      expect(content[0].slice(21, 24)).toBe(String(page))
      // Artwork rows are untouched by mounting; only the IDs shift.
      expect(content.slice(1)).toEqual(provider.resolvePage(page - 200).content.slice(1))
    }
    expect(mounted.resolvePage(900).content[0]).toContain('INDEX')
  })

  it('links within the shifted numbers', () => {
    expect(mounted.resolvePage(900).fasttext.map((link) => link.page)).toEqual([
      901, 902, 903, 904,
    ])
    expect(mounted.resolvePage(903).fasttext).toEqual([
      { color: 'cyan', label: 'INDEX', page: 900 },
    ])
  })
})

describe('mounted at P700 beside the catalogue', () => {
  it('reads through a Reader surface', async () => {
    const surface = new TeletextSurface({ cols: 80 })
    surface.setPageLoader(provider.createPageLoader())
    await surface.navigateTo(700)
    await surface.navigateTo(701)
    await surface.goBack()
    expect(surface.getCurrentPageNumber()).toBe(700)
    expect(rowText(surface, 0)).toContain('P700')
  })

  it('mounts beside the catalogue instead of replacing it', async () => {
    const loader = composePageLoaders(provider, new TeletextPageProvider().createPageLoader())
    expect((await loader(700)).title).toBe('INDEX')
    expect((await loader(703)).page).toBe(703)

    const catalogue = await loader(600)
    expect(catalogue.page).toBe(600)
    expect(catalogue.title).not.toBe('INDEX')
    // The course catalogue keeps P300.
    expect((await loader(300)).title).not.toBe('INDEX')
  })

describe('loading an edition over HTTP', () => {
  function stubFetch(files: Record<string, unknown>): typeof fetch {
    return (async (input: RequestInfo | URL) => {
      const name = String(input).split('/').pop() ?? ''
      if (!(name in files)) return { ok: false, status: 404 } as Response
      return { ok: true, status: 200, json: async () => files[name] } as Response
    }) as typeof fetch
  }

  const files = () => ({
    'manifest.json': manifest,
    ...Object.fromEntries(manifest.pages.map((entry, index) => [entry.file, editions[index]])),
  })

  it('fetches the manifest and its pages, then serves them', async () => {
    const { provider: loaded, manifest: seen } = await loadAfterHoursEdition(
      'https://example.test/after-hours/',
      { fetch: stubFetch(files()) },
    )
    expect(seen.page_base).toBe(700)
    expect(loaded.pageNumbers).toEqual([700, 701, 702, 703, 704, 705])
    expect(loaded.resolvePage(700).title).toBe('INDEX')
  })

  it('honours a different mount when asked', async () => {
    const { provider: loaded } = await loadAfterHoursEdition('https://example.test/after-hours', {
      fetch: stubFetch(files()),
      firstPage: 900,
    })
    expect(loaded.pageNumbers).toEqual([900, 901, 902, 903, 904, 905])
  })

  it('reports a missing manifest rather than serving nothing', async () => {
    await expect(
      loadAfterHoursEdition('https://example.test/none', { fetch: stubFetch({}) }),
    ).rejects.toThrow(/manifest unavailable/)
  })

  it('rejects an edition it does not understand', async () => {
    await expect(
      loadAfterHoursEdition('https://example.test/future', {
        fetch: stubFetch({ 'manifest.json': { ...manifest, schema: 'something/2' } }),
      }),
    ).rejects.toThrow(/unexpected After Hours edition schema/)
  })
})

})
