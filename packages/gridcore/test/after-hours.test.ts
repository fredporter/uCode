import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { TeletextSurface } from '../src/teletext/teletext-surface'
import { TeletextPageProvider } from '../src/teletext/page-provider'
import {
  AFTER_HOURS_INDEX_PAGE,
  AfterHoursProvider,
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

describe('page-number collision with the existing catalogue', () => {
  it('overlaps the course catalogue that already owns P300', () => {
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
    // P300 is the course index and P301–P310 are courses, so the collection
    // cannot be mounted without a decision on numbering or precedence.
    expect(overlappingPages(provider.pageNumbers, theirs)).toEqual([300, 301, 302, 303, 304, 305])
  })
})
