import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  composeAfterHoursRows,
  type AfterHoursEdition,
  type AfterHoursManifest,
} from '../src/teletext/after-hours'

const root = new URL('../../../library/teletext/harbour-lights/', import.meta.url)
const manifest = JSON.parse(
  readFileSync(new URL('manifest.json', root), 'utf8'),
) as AfterHoursManifest
const editions = manifest.pages.map(
  (entry) => JSON.parse(readFileSync(new URL(entry.file, root), 'utf8')) as AfterHoursEdition,
)

describe('Harbour Lights native classic page set', () => {
  it('ships the four classic pages the manifest names', () => {
    expect(manifest.schema).toBe('ucode.teletext.edition/1')
    expect(manifest.collection).toBe('harbour-lights')
    expect(manifest.columns).toBe(40)
    expect(manifest.rows).toBe(25)
    expect(manifest.page_base).toBe(300)
    expect(manifest.pages.map((entry) => entry.page)).toEqual([300, 301, 302, 303])
  })

  it('manifest hashes and sizes match the files on disk', () => {
    for (const entry of manifest.pages) {
      const bytes = readFileSync(new URL(entry.file, root))
      expect(bytes.length).toBe(entry.bytes)
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(entry.sha256)
      // Native set: no wide source fixture, provenance is the page itself.
      expect(entry.fixture_sha256).toBe(entry.sha256)
    }
  })

  it('keeps every page at 40 x 25, three layers, no cell out of bounds', () => {
    for (const edition of editions) {
      expect(edition.columns).toBe(40)
      expect(edition.rows).toBe(25)
      expect(edition.mosaic).toEqual({ columns: 2, rows: 3 })
      expect(edition.layers.map((layer) => layer.id)).toEqual(['header', 'scene', 'subject'])
      for (const layer of edition.layers) {
        for (const placed of layer.cells) {
          expect(placed.x).toBeGreaterThanOrEqual(0)
          expect(placed.x).toBeLessThan(40)
          expect(placed.y).toBeGreaterThanOrEqual(0)
          expect(placed.y).toBeLessThan(25)
        }
      }
      const rows = composeAfterHoursRows(edition)
      expect(rows).toHaveLength(25)
      for (const row of rows) expect([...row]).toHaveLength(40)
    }
  })

  it('masthead fits inside 40 columns and names its page', () => {
    for (const edition of editions) {
      const [masthead, status] = composeAfterHoursRows(edition)
      expect(masthead.slice(0, 4)).toBe(`P${edition.page}`)
      expect(masthead).toContain('HARBOUR')
      expect(masthead.slice(17, 20)).toBe(String(edition.page))
      expect(status.trimEnd().endsWith('SAT 06:15/25')).toBe(true)
    }
  })

  it('index lists every page and every page links back to the index', () => {
    const index = composeAfterHoursRows(editions[0]).join('\n')
    for (const page of [301, 302, 303]) expect(index).toContain(String(page))
    for (const edition of editions) {
      expect(composeAfterHoursRows(edition).join('\n')).toContain('P300 INDEX')
    }
  })
})
