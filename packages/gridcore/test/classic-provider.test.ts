import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  AfterHoursProvider,
  composeAfterHoursRows,
  type AfterHoursEdition,
  type AfterHoursManifest,
} from '../src/teletext/after-hours'

function loadSet(name: string): AfterHoursEdition[] {
  const root = new URL(`../../../library/teletext/${name}/`, import.meta.url)
  const manifest = JSON.parse(
    readFileSync(new URL('manifest.json', root), 'utf8'),
  ) as AfterHoursManifest
  return manifest.pages.map(
    (entry) => JSON.parse(readFileSync(new URL(entry.file, root), 'utf8')) as AfterHoursEdition,
  )
}

const LONE_SURROGATE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/

describe('classic 40-column sets through the provider', () => {
  it('composes astral mosaic sextants without lone surrogates, wide and classic', () => {
    for (const name of ['after-hours', 'after-hours-classic', 'daybreak', 'night-mail']) {
      for (const edition of loadSet(name)) {
        for (const row of composeAfterHoursRows(edition)) {
          expect(row).not.toMatch(LONE_SURROGATE)
          expect([...row]).toHaveLength(edition.columns)
        }
      }
    }
  })

  it('serves classic pages at 25 rows of 40 with their own title and clock', () => {
    const cases: Array<[string, number, string, string]> = [
      ['after-hours-classic', 703, 'NIGHT SHIFT', 'SAT 00:13/08'],
      ['daybreak', 101, 'FIRST LIGHT', 'FRI 06:00/25'],
      ['night-mail', 201, 'SIGNAL BOX', 'FRI 23:40/25'],
    ]
    for (const [name, page, title, date] of cases) {
      const provider = new AfterHoursProvider(loadSet(name))
      const resolved = provider.resolvePage(page)
      expect(resolved.title).toBe(title)
      expect(resolved.date).toBe(date)
      expect(resolved.content).toHaveLength(25)
      for (const row of resolved.content) expect([...row]).toHaveLength(40)
      expect(resolved.content[0].slice(0, 4)).toBe(`P${page}`)
      expect(resolved.content[0].slice(17, 20)).toBe(String(page))
    }
  })

  it('renumbers a classic set mounted at a new base without widening rows', () => {
    const mounted = new AfterHoursProvider(loadSet('daybreak'), { firstPage: 400 })
    const page = mounted.resolvePage(401)
    expect(page.title).toBe('FIRST LIGHT')
    expect(page.content[0].slice(0, 4)).toBe('P401')
    expect(page.content[0].slice(17, 20)).toBe('401')
    for (const row of page.content) expect([...row]).toHaveLength(40)
    expect(mounted.resolvePage(400).fasttext.map((link) => link.page)).toEqual([401, 402, 403])
  })
})
