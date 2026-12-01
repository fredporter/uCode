import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { TeletextSurface } from '../src/teletext/teletext-surface'
import { TeletextPageProvider } from '../src/teletext/page-provider'
import {
  AFTER_HOURS_INDEX_PAGE,
  AfterHoursProvider,
  composePageLoaders,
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
    expect(manifest.pages.map((entry) => entry.page)).toEqual([300, 301, 302, 303, 304, 305])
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
    const page = provider.resolvePage(303)
    expect(page.title).toBe('NIGHT SHIFT')
    expect(page.date).toBe('SAT 00:13/08')
  })

  it('links the index to every page and every page back to the index', () => {
    const index = provider.resolvePage(AFTER_HOURS_INDEX_PAGE)
    expect(index.fasttext.map((link) => link.page)).toEqual([301, 302, 303, 304, 305])
    expect(provider.resolvePage(302).fasttext).toEqual([
      { color: 'cyan', label: 'INDEX', page: AFTER_HOURS_INDEX_PAGE },
    ])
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
    await surface.loadPage(303)

    const page = provider.resolvePage(303)
    // Row 1 is the page's own masthead, not a reader header bar.
    expect(rowText(surface, 0)).toContain('P303')
    expect(rowText(surface, 0).trimEnd()).toBe(page.content[0].trimEnd())
    // The last row is the artwork's bottom border, not a status line.
    expect(rowText(surface, 23)).toBe(page.content[23])
  })

  it('keeps page-number navigation and back navigation working', async () => {
    const surface = new TeletextSurface({ cols: 80 })
    surface.setPageLoader(provider.createPageLoader())

    await surface.navigateTo(301)
    await surface.navigateTo(302)
    expect(surface.getCurrentPageNumber()).toBe(302)

    await surface.goBack()
    expect(surface.getCurrentPageNumber()).toBe(301)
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

  it('would collide at the authored numbers', () => {
    expect(overlappingPages(provider.pageNumbers, coursePages())).toEqual([
      300, 301, 302, 303, 304, 305,
    ])
  })

  it('clears the collision when mounted at P700', () => {
    const mounted = new AfterHoursProvider(editions, { firstPage: 700 })
    expect(overlappingPages(mounted.pageNumbers, coursePages())).toEqual([])
  })
})

describe('mounted at P700–P705', () => {
  const mounted = new AfterHoursProvider(editions, { firstPage: 700 })

  it('serves the collection under its mounted numbers', () => {
    expect(mounted.indexPage).toBe(700)
    expect(mounted.pageNumbers).toEqual([700, 701, 702, 703, 704, 705])
    expect(mounted.ownsPage(700)).toBe(true)
    expect(mounted.ownsPage(300)).toBe(false)
    expect(() => mounted.resolvePage(300)).toThrow(/no page 300/)
  })

  it('renumbers the masthead so the page agrees with its number', () => {
    for (const page of mounted.pageNumbers) {
      const { content } = mounted.resolvePage(page)
      expect([...content[0]]).toHaveLength(80)
      expect(content[0].slice(0, 4)).toBe(`P${page}`)
      expect(content[0].slice(21, 24)).toBe(String(page))
    }
    expect(mounted.resolvePage(700).content[0]).toContain('INDEX')
  })

  it('leaves every artwork row untouched', () => {
    for (const page of mounted.pageNumbers) {
      expect(mounted.resolvePage(page).content.slice(1)).toEqual(
        provider.resolvePage(page - 400).content.slice(1),
      )
    }
  })

  it('links the index and back navigation to mounted numbers', () => {
    expect(mounted.resolvePage(700).fasttext.map((link) => link.page)).toEqual([
      701, 702, 703, 704, 705,
    ])
    expect(mounted.resolvePage(703).fasttext).toEqual([
      { color: 'cyan', label: 'INDEX', page: 700 },
    ])
  })

  it('reads the same through a Reader surface', async () => {
    const surface = new TeletextSurface({ cols: 80 })
    surface.setPageLoader(mounted.createPageLoader())
    await surface.navigateTo(700)
    await surface.navigateTo(701)
    await surface.goBack()
    expect(surface.getCurrentPageNumber()).toBe(700)
    expect(rowText(surface, 0)).toContain('P700')
  })

  it('mounts beside the catalogue instead of replacing it', async () => {
    const loader = composePageLoaders(mounted, new TeletextPageProvider().createPageLoader())
    expect((await loader(700)).title).toBe('INDEX')
    expect((await loader(703)).page).toBe(703)

    const catalogue = await loader(600)
    expect(catalogue.page).toBe(600)
    expect(catalogue.title).not.toBe('INDEX')
    // The course catalogue keeps P300.
    expect((await loader(300)).title).not.toBe('INDEX')
  })
})
