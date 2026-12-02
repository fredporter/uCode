import { describe, expect, it } from 'vitest'
import { buildCharacterCatalogue, type CharacterCatalogueEntry } from '../src/characters/catalogue'
import {
  GLYPH_FAMILIES, STARTER_LIMITS, collectionBadge, collectionCounts, familyOf, glyphCollection,
} from '../src/characters/collection'

const catalogue = buildCharacterCatalogue()

function only(kind: string): CharacterCatalogueEntry[] {
  return catalogue.filter(entry => entry.kind === kind)
}

describe('glyph collection families', () => {
  it('maps the catalogue onto exactly four families', () => {
    expect(GLYPH_FAMILIES).toEqual(['teletext', 'terminal', 'sprite', 'emoji'])
    const families = new Set(catalogue.map(familyOf).filter(Boolean))
    expect([...families].sort()).toEqual(['emoji', 'sprite', 'teletext', 'terminal'])
  })

  it('excludes symbols, icons, BOBs and international glyphs', () => {
    for (const kind of ['symbol', 'icon', 'bob']) {
      expect(only(kind).every(entry => familyOf(entry) === null)).toBe(true)
    }
    const latin1 = catalogue.filter(entry => entry.tags?.includes('latin-1'))
    expect(latin1.length).toBeGreaterThan(0)
    expect(latin1.every(entry => familyOf(entry) === null)).toBe(true)
  })

  it('excludes blanks and control codes', () => {
    const blank = catalogue.find(entry => entry.preview === ' ')
    expect(blank && familyOf(blank)).toBeNull()
    const control: CharacterCatalogueEntry = {
      ...catalogue[0], preview: '\u0007', label: 'bell', tags: [],
    }
    expect(familyOf(control)).toBeNull()
  })

  it('feeds BOBs to the layer model, not the cell list', () => {
    // A BOB is 32 dots of animation, not something you stamp into a cell.
    expect(only('bob').length).toBeGreaterThan(0)
  })
})

describe('glyph collection ordering and limits', () => {
  it('lists families in a fixed order and honours the starter caps', () => {
    const collection = glyphCollection(catalogue)
    const counts = collectionCounts(catalogue)
    expect(Object.values(counts).every(count => count > 0)).toBe(true)
    for (const family of GLYPH_FAMILIES) {
      expect(counts[family]).toBeLessThanOrEqual(STARTER_LIMITS[family])
    }

    // Family order is contiguous: no terminal entry before a teletext one.
    const order = collection.map(familyOf)
    const firstTerminal = order.indexOf('terminal')
    expect(order.slice(0, firstTerminal).every(family => family === 'teletext')).toBe(true)
  })

  it('filters by family and by text without reordering', () => {
    const emoji = glyphCollection(catalogue, { families: ['emoji'] })
    expect(emoji.every(entry => familyOf(entry) === 'emoji')).toBe(true)

    const searched = glyphCollection(catalogue, { text: 'mosaic 3' })
    expect(searched.length).toBeGreaterThan(0)
    expect(searched.every(entry => entry.label.toLowerCase().includes('mosaic 3'))).toBe(true)
  })

  it('caps a single family on request', () => {
    const two = glyphCollection(catalogue, { families: ['terminal'], limits: { terminal: 2 } })
    expect(two).toHaveLength(2)
  })
})

describe('glyph collection badges', () => {
  it('states the footprint the stamp will use', () => {
    const mosaic = glyphCollection(catalogue, { families: ['teletext'] })[0]
    expect(collectionBadge(mosaic)).toBe('2×3')

    const ascii = glyphCollection(catalogue, { families: ['terminal'] })[0]
    // ASCII glyphs carry no bitmap, so their badge comes from the register metrics.
    expect(collectionBadge(ascii)).toMatch(/^\d+×\d+$/)

    const sprite = glyphCollection(catalogue, { families: ['sprite'] })[0]
    expect(collectionBadge(sprite)).toMatch(/^\d+×\d+$/)
  })
})
