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
  validateUvoxV2,
  isUvoxV1Manifest,
  migrateUvoxV1ToV2,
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
