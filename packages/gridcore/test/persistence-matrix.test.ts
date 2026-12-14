import { describe, expect, it } from 'vitest'
import {
  SurfaceStore,
  buildCharacterCatalogue,
  deserializeCharacterCatalogue,
  deserializeLayerProject,
  deserializeProject,
  deserializeSymbolMap,
  deserializeWorldStack,
  serializeCharacterCatalogue,
  serializeLayerProject,
  serializeProject,
  serializeSymbolMap,
  createWorldStack,
  serializeWorldStack,
  adoptWorldStackV2,
  adoptWorldStackV3,
  PixelAnimation,
  createPixelBuffer,
  MAX_PIXEL_ANIMATION_PIXELS,
  MAX_SYMBOL_MAP_GLYPHS,
  migrateUvoxV1ToV2,
  importUvoxV2,
  validateUvoxV2,
  isUvoxV1Manifest,
  type UvoxV1Manifest,
} from '../src/index'

/**
 * Single corrupted / unsupported / partial / oversized matrix across every
 * persisted GridCore format (Sprint F5 / Macro D gate). Each loader must
 * reject before allocating its buffers, with a named error — never a partial
 * document, never a crash of another kind.
 */
describe('persistence corruption matrix', () => {
  it('project: rejects null, wrong format/version, bad dims, oversized, partial grid', () => {
    expect(() => deserializeProject(null)).toThrow('Invalid project')
    expect(() => deserializeProject(42)).toThrow('Invalid project')
    expect(() => deserializeProject({ format: 'nope', version: 1 })).toThrow('Unsupported project format')
    expect(() => deserializeProject({ format: 'ucode-project-v1', version: 99 })).toThrow('Unsupported project version')
    expect(() => deserializeProject({ format: 'ucode-project-v1', version: 1, cols: 0, rows: 5 })).toThrow('Invalid project dimensions')
    expect(() => deserializeProject({ format: 'ucode-project-v1', version: 1, cols: 2000, rows: 2000 })).toThrow('cell limit')
  })

  it('layer project: rejects unsupported version/format/oversized/partial rows', () => {
    expect(() => deserializeLayerProject(null)).toThrow('Invalid layer project')
    expect(() => deserializeLayerProject({ format: 'ucode-layer-project-v2', version: 99 })).toThrow('Unsupported layer project version')
    expect(() => deserializeLayerProject({ format: 'nope', version: 2 })).toThrow('Unsupported layer project format')
    expect(() => deserializeLayerProject({ format: 'ucode-layer-project-v2', version: 2, cols: 2000, rows: 2000, layers: [] })).toThrow('cell limit')
  })

  it('character catalogue: rejects bad format, duplicate id, unknown bitmapId, grapheme mismatch', () => {
    expect(() => deserializeCharacterCatalogue(null)).toThrow('Invalid character catalogue')
    expect(() => deserializeCharacterCatalogue({ format: 'nope', version: 1, entries: [] })).toThrow('Unsupported character catalogue format')
    const good = serializeCharacterCatalogue(buildCharacterCatalogue().slice(0, 2))
    const dup = JSON.parse(JSON.stringify(good)); dup.entries.push({ ...dup.entries[0] })
    expect(() => deserializeCharacterCatalogue(dup)).toThrow(/Invalid character catalogue entry/)
    const badBitmap = JSON.parse(JSON.stringify(good)); badBitmap.entries[0].bitmapId = 'no-such-bitmap'
    // Only meaningful if the entry relies on bitmapId resolution.
    if (!badBitmap.entries[0].bitmap) expect(() => deserializeCharacterCatalogue(badBitmap)).toThrow(/Invalid character catalogue entry/)
    const badGrapheme = JSON.parse(JSON.stringify(good))
    const idx = badGrapheme.entries.findIndex((e: { grapheme?: unknown }) => e.grapheme)
    if (idx >= 0) { badGrapheme.entries[idx].grapheme = { ...badGrapheme.entries[idx].grapheme, text: 'X' }; expect(() => deserializeCharacterCatalogue(badGrapheme)).toThrow(/Invalid character catalogue entry/) }
  })

  it('world stack: rejects wrong format/version/oversized, and v2/v3 need adoption', () => {
    expect(() => deserializeWorldStack({ format: 'nope', version: 1 })).toThrow()
    expect(() => deserializeWorldStack({ format: 'ucode-world-stack-v4', version: 'x' })).toThrow()
    expect(() => deserializeWorldStack({ format: 'ucode-world-stack-v2' })).toThrow(/adoptWorldStackV2/)
    expect(() => deserializeWorldStack({ format: 'ucode-world-stack-v3' })).toThrow(/adoptWorldStackV3/)
    expect(() => deserializeWorldStack(null)).toThrow()
  })

  it('symbol map: rejects bad format and oversized/non-scalar keys', () => {
    expect(() => deserializeSymbolMap(null)).toThrow()
    expect(() => deserializeSymbolMap({ format: 'nope' })).toThrow()
  })

  it('uvox/2: validator never throws and reports problems for corrupted manifests', () => {
    for (const bad of [null, 42, 'x', [], {}, { format: 'nope' }]) {
      const res = validateUvoxV2(bad)
      expect(res.valid).toBe(false); expect(res.problems.length).toBeGreaterThan(0)
    }
  })

  it('uvox v1 migration detector rejects non-v1 input', () => {
    expect(isUvoxV1Manifest({ format: 'nope' })).toBe(false)
    expect(isUvoxV1Manifest(null)).toBe(false)
  })

  // ── Macro D CP3: completion of the matrix ──────────────────────────────

  it('project: rejects partial grid rows, missing pixel state and mismatched layer dims', () => {
    const store = new SurfaceStore({ cols: 4, rows: 2, seedBaselineLayers: true })
    const good = JSON.parse(JSON.stringify(store.serializeProject()))
    const shortGrid = JSON.parse(JSON.stringify(good))
    shortGrid.grid = shortGrid.grid.slice(0, 1)
    expect(() => deserializeProject(shortGrid)).toThrow('Invalid project grid')
    const noPixel = JSON.parse(JSON.stringify(good))
    delete noPixel.pixel
    expect(() => deserializeProject(noPixel)).toThrow('Invalid project pixel state')
    const badDims = JSON.parse(JSON.stringify(good))
    badDims.layers.cols = 99
    expect(() => deserializeProject(badDims)).toThrow('layer dimensions do not match')
  })

  it('layer project: v1 migrates losslessly, partial rows and aggregate oversize are refused', () => {
    const v1 = {
      format: 'ucode-layer-project-v1',
      version: 1,
      cols: 2,
      rows: 1,
      layers: [{
        name: 'legacy',
        visible: true,
        opacity: 1,
        blendMode: 'normal',
        locked: false,
        cells: [[{ c: 'A', f: 2, b: 0 }, { c: 'B', f: 3, b: 1 }]],
      }],
    }
    const { composer } = deserializeLayerProject(v1)
    const back = serializeLayerProject(composer, null)
    expect(back.format).toBe('ucode-layer-project-v2')
    expect(back.layers[0].cells[0][0].c).toBe('A')
    expect(back.layers[0].cells[0][1]).toMatchObject({ c: 'B', f: 3, b: 1 })

    const partial = JSON.parse(JSON.stringify(back))
    partial.layers[0].cells = []
    expect(() => deserializeLayerProject(partial)).toThrow('Invalid layer 0')
    const oversized = {
      format: 'ucode-layer-project-v2',
      version: 2,
      cols: 1000,
      rows: 1000,
      layers: [
        { name: 'a', visible: true, opacity: 1, blendMode: 'normal', locked: false, cells: [] },
        { name: 'b', visible: true, opacity: 1, blendMode: 'normal', locked: false, cells: [] },
      ],
    }
    expect(() => deserializeLayerProject(oversized)).toThrow('cell limit')
  })

  it('pixel animation: rejects bad format/version, oversized frames and partial frames; round-trips', () => {
    expect(() => PixelAnimation.deserialize(null)).toThrow('Invalid pixel animation')
    expect(() => PixelAnimation.deserialize({ format: 'nope', version: 1 })).toThrow('Unsupported pixel animation format')
    expect(() => PixelAnimation.deserialize({ format: 'ucode-pixel-animation-v1', version: 99 })).toThrow('Unsupported pixel animation version')
    expect(() => PixelAnimation.deserialize({
      format: 'ucode-pixel-animation-v1', version: 1, width: 2000, height: 2000,
      frames: [{ name: 'F', durationMs: 120, pixels: [] }],
    })).toThrow('pixel limit')
    expect(() => PixelAnimation.deserialize({
      format: 'ucode-pixel-animation-v1', version: 1, width: 2, height: 2, frames: [],
    })).toThrow('Invalid pixel animation dimensions or frames')
    expect(() => PixelAnimation.deserialize({
      format: 'ucode-pixel-animation-v1', version: 1, width: 2, height: 2,
      frames: [{ name: 'F', durationMs: 120, pixels: [1, 2] }],
    })).toThrow('Invalid pixel frame 0')

    const animation = new PixelAnimation(createPixelBuffer(7, 2, 2), 2, 2)
    const restored = PixelAnimation.deserialize(JSON.parse(JSON.stringify(animation.serialize())))
    expect(restored.length).toBe(1)
    expect(Array.from(restored.current().pixels)).toEqual([7, 7, 7, 7])
    expect(MAX_PIXEL_ANIMATION_PIXELS).toBe(1_000_000)
  })

  it('symbol map: rejects oversize, surrogate keys and out-of-range pixels', () => {
    const oversized: Record<string, number[]> = {}
    const blank = Array.from({ length: 24 * 24 }, () => 0)
    for (let i = 0; i <= MAX_SYMBOL_MAP_GLYPHS; i++) {
      oversized[`U+${(0x100 + i).toString(16).toUpperCase().padStart(4, '0')}`] = blank
    }
    expect(() => deserializeSymbolMap({ format: 'ucode-symbol-map-v1', glyphs: oversized }))
      .toThrow(/glyph limit/)
    expect(() => deserializeSymbolMap({ format: 'ucode-symbol-map-v1', glyphs: { 'U+D800': blank } }))
      .toThrow('Invalid symbol map glyph')
    expect(() => deserializeSymbolMap({
      format: 'ucode-symbol-map-v1',
      glyphs: { 'U+0041': [...blank.slice(0, -1), 99] },
    })).toThrow('Invalid symbol map glyph')
  })

  it('world stack: round-trips, refuses oversize by header, and v2/v3 adoption is exact or refused by name', () => {
    const stack = createWorldStack()
    const back = deserializeWorldStack(JSON.parse(JSON.stringify(serializeWorldStack(stack))))
    expect(back.grids).toHaveLength(1)
    expect(back.activeAddress).toBe(stack.activeAddress)

    const oversized = { ...JSON.parse(JSON.stringify(stack)), grids: Array.from({ length: 1001 }, () => stack.grids[0]) }
    expect(() => deserializeWorldStack(oversized)).toThrow('grid limit')

    const v2grid = createWorldStack().grids[0]
    const v2 = {
      format: 'ucode-world-stack-v2', version: 2, cols: 80, rows: 96,
      activeAddress: 'EARTH:L200', grids: [v2grid], links: [],
    }
    const adoptedV2 = adoptWorldStackV2(v2)
    expect(adoptedV2.stack.format).toBe('ucode-world-stack-v4')
    expect(adoptedV2.migration.grids).toBe(1)
    expect(() => adoptWorldStackV2({ ...v2, grids: [v2grid, v2grid] })).toThrow(/map this stack/)

    const v3 = { format: 'ucode-world-stack-v3', version: 3, cols: 80, rows: 96, grids: [v2grid], links: [] }
    expect(adoptWorldStackV3(v3).stack.format).toBe('ucode-world-stack-v4')
    expect(() => deserializeWorldStack({ format: 'ucode-world-stack-v1', version: 1 }))
      .toThrow(/adoptWorldStackV1/)
  })

  it('uvox/2: migration from v1 validates and imports; corrupted v2 manifests validate as invalid', () => {
    const v1: UvoxV1Manifest = {
      format: 'uvox/1.0',
      gridId: 'matrix-grid',
      cols: 40,
      rows: 25,
      createdAt: '2024-01-01T00:00:00.000Z',
      cells: [{ x: 0, y: 0, layer: 0, char: '#', fg: 2, bg: 0, coord: 'L340-0000-0000-0' }],
    }
    const migrated = migrateUvoxV1ToV2(v1, { sourceVersion: 'matrix-test' })
    expect(validateUvoxV2(migrated).valid).toBe(true)
    const imported = importUvoxV2(JSON.parse(JSON.stringify(migrated)))
    expect(imported.manifest.format).toBe('uvox/2')

    for (const bad of [null, 42, [], {}, { format: 'uvox/2' }]) {
      expect(validateUvoxV2(bad).valid).toBe(false)
    }
  })

  it('round trips stay lossless for project, layers, catalogue, symbol map', () => {
    const store = new SurfaceStore({ cols: 4, rows: 2, seedBaselineLayers: true })
    store.gridEditor.placeCharacter(1, 0, 'Z')
    const doc = store.serializeProject()
    const back = deserializeProject(JSON.parse(JSON.stringify(doc)))
    expect(back.cols).toBe(4); expect(back.restored.gridBuffer[0][1].char).toBe('Z')
    const layerDoc = serializeLayerProject(store.layerComposer, store.getSelectedLayerId())
    const layerBack = deserializeLayerProject(JSON.parse(JSON.stringify(layerDoc)))
    expect(layerBack.composer.list()).toHaveLength(store.layerComposer.list().length)
    const cat = serializeCharacterCatalogue(buildCharacterCatalogue().slice(0, 3))
    expect(deserializeCharacterCatalogue(JSON.parse(JSON.stringify(cat)))).toHaveLength(3)
    const buf = new Uint8Array(24 * 24); buf[0] = 7; const sm = serializeSymbolMap(new Map([[65, buf]]))
    expect(deserializeSymbolMap(JSON.parse(JSON.stringify(sm))).size).toBe(1)
  })
})
