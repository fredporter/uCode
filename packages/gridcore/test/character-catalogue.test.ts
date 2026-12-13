import { describe, expect, it } from 'vitest'
import { CHARACTER_CATALOGUE, deserializeCharacterCatalogue, searchCharacterCatalogue, serializeCharacterCatalogue } from '../src/characters/catalogue'

describe('character catalogue', () => {
  it('unifies curated retro symbols, modern emoji, mosaics and sprites', () => {
    const emoji = CHARACTER_CATALOGUE.filter(item => item.kind === 'emoji')
    expect(emoji).toHaveLength(103)
    expect(CHARACTER_CATALOGUE.filter(item => item.kind === 'teletext-mosaic')).toHaveLength(128)
    expect(emoji.some(item => item.preview === '❤️')).toBe(true)
    expect(emoji.some(item => item.preview === '👍🏽')).toBe(true)
    expect(emoji.some(item => item.preview === '👩‍💻')).toBe(true)
    expect(emoji.some(item => item.preview === '🦄')).toBe(false)
    expect(CHARACTER_CATALOGUE.some(item => item.kind === 'sprite')).toBe(true)
    expect(CHARACTER_CATALOGUE.some(item => item.kind === 'icon')).toBe(true)
    expect(CHARACTER_CATALOGUE.some(item => item.kind === 'bob')).toBe(true)
    expect(CHARACTER_CATALOGUE.filter(item => item.kind === 'sprite').every(item => item.bitmap?.pixels.some(Boolean))).toBe(true)
    expect(CHARACTER_CATALOGUE.filter(item => item.kind === 'bob').every(item => (item.frames?.length ?? 0) >= 2)).toBe(true)
  })

  it('searches labels, tags, grapheme ids, category and register', () => {
    expect(searchCharacterCatalogue(CHARACTER_CATALOGUE, { text: 'box drawing', limit: 5 })).toHaveLength(5)
    expect(searchCharacterCatalogue(CHARACTER_CATALOGUE, { category: 'emoji' }).every(item => item.kind === 'emoji')).toBe(true)
    expect(searchCharacterCatalogue(CHARACTER_CATALOGUE, { category: 'teletext-mosaic', register: 'square' })).toEqual([])
    expect(searchCharacterCatalogue(CHARACTER_CATALOGUE, { text: '1F469' }).some(item => item.preview === '👩‍💻')).toBe(true)
  })

  it('declares fallback/provenance and round-trips a versioned document', () => {
    expect(CHARACTER_CATALOGUE.every(item =>
      item.version === 1 && item.rendering && item.provenance && item.license &&
      item.tags.length && item.registers.length && item.metrics.width > 0 && item.metrics.height > 0,
    )).toBe(true)
    const source = CHARACTER_CATALOGUE.slice(0, 3)
    expect(deserializeCharacterCatalogue(serializeCharacterCatalogue(source)).map(item => item.id))
      .toEqual(source.map(item => item.id))
    expect(() => deserializeCharacterCatalogue({ format: 'old' })).toThrow('Unsupported')
    const incomplete = JSON.parse(JSON.stringify(serializeCharacterCatalogue(source)))
    delete incomplete.entries[0].version
    expect(() => deserializeCharacterCatalogue(incomplete)).toThrow('Invalid character catalogue entry 0')
  })

  it('round-trips independent sprite and BOB pixel payloads', () => {
    const sprite = CHARACTER_CATALOGUE.find(item => item.kind === 'sprite')!
    const bob = CHARACTER_CATALOGUE.find(item => item.kind === 'bob')!
    const document = JSON.parse(JSON.stringify(serializeCharacterCatalogue([sprite, bob])))
    const [restoredSprite, restoredBob] = deserializeCharacterCatalogue(document)

    expect(restoredSprite.bitmap).toEqual(sprite.bitmap)
    expect(restoredBob.bitmap).toEqual(bob.bitmap)
    expect(restoredBob.frames).toEqual(bob.frames)
    restoredSprite.bitmap!.pixels[0] = !restoredSprite.bitmap!.pixels[0]
    expect(sprite.bitmap!.pixels[0]).not.toBe(restoredSprite.bitmap!.pixels[0])
  })

  it('rejects malformed sprite and BOB pixel payloads', () => {
    const sprite = CHARACTER_CATALOGUE.find(item => item.kind === 'sprite')!
    const bob = CHARACTER_CATALOGUE.find(item => item.kind === 'bob')!
    const malformedSprite = serializeCharacterCatalogue([sprite])
    malformedSprite.entries[0].bitmap!.pixels.pop()
    expect(() => deserializeCharacterCatalogue(malformedSprite)).toThrow('Invalid character catalogue entry 0')

    const malformedBob = serializeCharacterCatalogue([bob])
    malformedBob.entries[0].frames![0].pixels[0] = 'invalid' as unknown as boolean
    expect(() => deserializeCharacterCatalogue(malformedBob)).toThrow('Invalid character catalogue entry 0')
  })

  it('distinguishes baked core artwork from platform emoji fallbacks', () => {
    const baked = CHARACTER_CATALOGUE.filter(item => item.rendering === 'deterministic-bitmap')
    expect(baked.length).toBeGreaterThanOrEqual(17)
    expect(baked.every(item => item.bitmapId?.startsWith('U+') || item.bitmap !== undefined)).toBe(true)
    expect(CHARACTER_CATALOGUE.find(item => item.preview === '😀')?.rendering)
      .toBe('deterministic-bitmap')
    expect(CHARACTER_CATALOGUE.find(item => item.preview === '🧑‍🚀')?.rendering)
      .toBe('platform-fallback')
  })

  it('classifies baked Latin-1 glyphs as deterministic bitmaps', () => {
    const latin1 = CHARACTER_CATALOGUE.filter(item => item.tags?.includes('latin-1'))
    expect(latin1).toHaveLength(96)
    expect(latin1.every(item => item.rendering === 'deterministic-bitmap')).toBe(true)
    expect(latin1.every(item => item.bitmapId?.startsWith('U+00'))).toBe(true)
  })
})

describe('classification truth (CP1)', () => {
  it('invariant: every deterministic-bitmap entry resolves to pixels', async () => {
    const { characterToPixels } = await import('../src/characters/catalogue')
    const det = CHARACTER_CATALOGUE.filter(item => item.rendering === 'deterministic-bitmap')
    expect(det.length).toBeGreaterThan(200)
    for (const item of det) {
      const px = characterToPixels(item)
      expect(px, item.id).not.toBeNull()
      expect(px!.pixels.length).toBe(px!.width * px!.height)
    }
  })

  it('classifies Bedstead box/block glyphs deterministic and uncurated', () => {
    const box = CHARACTER_CATALOGUE.filter(item => item.kind === 'symbol' && item.tags?.includes('box drawing'))
    const det = box.filter(item => item.rendering === 'deterministic-bitmap')
    expect(det.length).toBeGreaterThanOrEqual(100)
    expect(det.every(item => item.curated !== true)).toBe(true)
    // ASCII now resolves via Terminal atlas (8x8) and/or Bedstead (12x20).
    const ascii = CHARACTER_CATALOGUE.filter(item => item.kind === 'glyph' && item.family === 'terminal')
    expect(ascii.every(item => item.rendering === 'deterministic-bitmap')).toBe(true)
    // Uncurated platform fallbacks remain explicitly uncurated.
    const fb = CHARACTER_CATALOGUE.filter(item => item.rendering === 'platform-fallback')
    expect(fb.length).toBeGreaterThan(0)
    expect(fb.every(item => item.curated !== true)).toBe(true)
  })

  it('searches by uCode id', () => {
    const hits = searchCharacterCatalogue(CHARACTER_CATALOGUE, { text: 'emoji:U+2764' })
    expect(hits.some(item => item.preview === '\u2764\ufe0f')).toBe(true)
  })
})

describe('Macro B: broad emoji honesty', () => {
  it('labels every platform-fallback emoji as uncurated compatibility reference', async () => {
    const { characterToPixels } = await import('../src/characters/catalogue')
    const fallback = CHARACTER_CATALOGUE.filter(item => item.kind === 'emoji' && item.rendering === 'platform-fallback')
    expect(fallback.length).toBeGreaterThan(0)
    for (const item of fallback) {
      expect(item.curated, item.id).not.toBe(true)
      expect(item.provenance, item.id).toContain('platform fallback')
      expect(item.license, item.id).toBeTruthy()
      expect(item.tags, item.id).toContain('uncurated')
      expect(characterToPixels(item), item.id).toBeNull()
    }
    const baked = CHARACTER_CATALOGUE.filter(item => item.kind === 'emoji' && item.rendering === 'deterministic-bitmap')
    for (const item of baked) expect(characterToPixels(item), item.id).not.toBeNull()
  })

  it('every catalogue entry carries reviewed rendering/provenance/licensing metadata', () => {
    for (const item of CHARACTER_CATALOGUE) {
      expect(item.rendering, item.id).toBeTruthy()
      expect(item.provenance?.trim(), item.id).toBeTruthy()
      expect(item.license?.trim(), item.id).toBeTruthy()
    }
  })
})

describe('curated packs (CP3)', () => {
  it('every icon/sprite/bob is curated deterministic with non-blank distinct art', async () => {
    const { characterToPixels } = await import('../src/characters/catalogue')
    for (const kind of ['icon', 'sprite', 'bob'] as const) {
      const pack = CHARACTER_CATALOGUE.filter(item => item.kind === kind)
      expect(pack.length).toBeGreaterThan(0)
      for (const item of pack) {
        expect(item.rendering, item.id).toBe('deterministic-bitmap')
        expect(item.curated, item.id).toBe(true)
        const px = characterToPixels(item)
        expect(px, item.id).not.toBeNull()
        expect((px!.pixels as unknown[]).some(Boolean), item.id).toBe(true)
      }
    }
    const sprites = CHARACTER_CATALOGUE.filter(item => item.kind === 'sprite')
    const signatures = sprites.map(item => item.bitmap!.pixels.join(''))
    expect(new Set(signatures).size).toBe(signatures.length)
    const bobs = CHARACTER_CATALOGUE.filter(item => item.kind === 'bob')
    for (const bob of bobs) {
      expect(bob.frames!.length).toBeGreaterThanOrEqual(2)
      expect(bob.frameDurationMs!.length).toBe(bob.frames!.length)
      const distinct = new Set(bob.frames!.map(f => f.pixels.join('')))
      expect(distinct.size, bob.id).toBeGreaterThan(1)
    }
    const spriteIds = new Set(sprites.map(i => i.id))
    expect(bobs.every(b => !spriteIds.has(b.id))).toBe(true)
  })

  it('rejects duplicate ids, grapheme mismatch and unknown bitmapId (CP3 hardening)', async () => {
    const { serializeCharacterCatalogue: ser, deserializeCharacterCatalogue: de } = await import('../src/characters/catalogue')
    const one = CHARACTER_CATALOGUE.slice(0, 1)
    const dup = ser([one[0], one[0]])
    expect(() => de(dup)).toThrow('Invalid character catalogue entry 1')
    const bad = ser(one)
    ;(bad.entries[0] as unknown as { grapheme: { id: string } }).grapheme.id = 'U+FFFF'
    expect(() => de(bad)).toThrow('Invalid character catalogue entry 0')
    const unknown = ser(one)
    unknown.entries[0].bitmapId = 'U+10FFFD'
    expect(() => de(unknown)).toThrow('Invalid character catalogue entry 0')
  })
})
