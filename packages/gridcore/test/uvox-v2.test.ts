import { describe, expect, it } from 'vitest'
import {
  exportUvoxV2,
  migrateUvoxV1ToV2,
  type UvoxV1Manifest,
} from '../src/uvox/v2'
import { createGrid } from '../src/geometry/grid'
import type { LayerMap } from '../src/seeds/layer-map'
import {
  bobBlitterFromUvox,
  importUvoxV2,
  serializeUvoxV2,
  validateUvoxV2,
} from '../src/uvox/v2'
import { BobBlitter, createBobFromAscii, createSpriteBank } from '../src/coordinates/bob'
import { charToPattern } from '../src/seeds/render-seed'
import { toGrapheme } from '../src/characters/grapheme'
import type { CharacterCatalogueEntry } from '../src/characters/catalogue'

describe('uvox/2 exporter', () => {
  it('exports a minimal uvox/2 manifest from layer maps', () => {
    const layerMap: LayerMap = {
      format: 'ucode-layer-map-v3',
      name: 'Test Map',
      projection: 'equirectangular',
      bounds: { latMin: -10, latMax: 10, lonMin: -10, lonMax: 10 },
      cols: 80,
      rows: 96,
      layers: [
        {
          id: 'terrain',
          name: 'Terrain',
          colour: 2,
          cells: [
            { col: 0, row: 0, pattern: 63, fg: 2, bg: 0, z: 100 },
            { col: 10, row: 10, pattern: 1, char: 'A', fg: 7, bg: 0 },
          ],
        },
      ],
    }

    const manifest = exportUvoxV2({
      sourceVersion: '1.0.0-test',
      layerMaps: [layerMap],
    })

    expect(manifest.format).toBe('uvox/2')
    expect(manifest.exportId).toBeDefined()
    expect(manifest.createdAt).toBeDefined()
    expect(manifest.sourceVersion).toBe('1.0.0-test')
    expect(manifest.geography.layerGrid).toEqual({ cols: 80, rows: 96 })
    expect(manifest.geography.worldLevelStep).toBe(100)
    expect(manifest.geography.firstSurfaceLevel).toBe(200)
    expect(manifest.layerMaps).toHaveLength(1)
    expect(manifest.layerMaps[0].id).toBe('terrain')
    expect(manifest.layerMaps[0].cells).toHaveLength(2)
    expect(manifest.layerMaps[0].cells[0].z).toBe(100)
    expect(manifest.layerMaps[0].cells[1].char).toBe('A')
  })
})

describe('uvox/1.0 → uvox/2 migration', () => {
  function v1Manifest(): UvoxV1Manifest {
    return {
      format: 'uvox/1.0',
      gridId: 'test-grid',
      cols: 40,
      rows: 25,
      createdAt: '2024-01-01T00:00:00.000Z',
      cells: [
        { x: 0, y: 0, layer: 0, char: '#', fg: 2, bg: 0, coord: 'L340-0000-0000-0' },
        { x: 39, y: 24, layer: 0, char: 'A', fg: 7, bg: 0, coord: 'L340-2718-0000-0' },
        { x: 5, y: 5, layer: 1, char: 'B', fg: 1, bg: 0, coord: 'L340-0505-0001-0' },
      ],
    }
  }

  it('migrates uvox/1.0 to uvox/2', () => {
    const v2 = migrateUvoxV1ToV2(v1Manifest(), { sourceVersion: '1.0.0-test' })

    expect(v2.format).toBe('uvox/2')
    expect(v2.exportId).toContain('migrated-test-grid')
    expect(v2.sourceVersion).toBe('1.0.0-test')
    expect(v2.geography.layerGrid).toEqual({ cols: 80, rows: 96 })
    expect(v2.layerMaps).toHaveLength(2) // Two layers in v1

    // Layer 0 cells
    const layer0 = v2.layerMaps.find(lm => lm.id === 'layer-0') ?? v2.layerMaps[0]
    expect(layer0.cells).toHaveLength(2)
    expect(layer0.cells[0].col).toBe(0)
    expect(layer0.cells[0].row).toBe(0)
    expect(layer0.cells[0].char).toBe('#')
    expect(layer0.cells[0].fg).toBe(2)

    // Layer 1 cells
    const layer1 = v2.layerMaps.find(lm => lm.id === 'layer-1') ?? v2.layerMaps[1]
    expect(layer1.cells).toHaveLength(1)
    expect(layer1.cells[0].col).toBe(5)
    expect(layer1.cells[0].row).toBe(5)
    expect(layer1.cells[0].char).toBe('B')
    expect(layer1.cells[0].fg).toBe(1)
  })

  it('includes default teletext page', () => {
    const v2 = migrateUvoxV1ToV2(v1Manifest(), { sourceVersion: '1.0.0-test' })

    expect(v2.teletextPages).toHaveLength(1)
    expect(v2.teletextPages[0].page).toBe(100)
    expect(v2.teletextPages[0].title).toContain('test-grid')
  })

  it('includes provenance', () => {
    const v2 = migrateUvoxV1ToV2(v1Manifest(), {
      sourceVersion: '1.0.0-test',
      ucode1Commit: 'abc123',
      gridcoreVersion: '1.0.0',
    })

    expect(v2.provenance.exportedBy).toContain('gridcore')
    expect(v2.provenance.ucode1Commit).toBe('abc123')
    expect(v2.provenance.gridcoreVersion).toBe('1.0.0')
  })
})

describe('Sprint 4 freeze gate (S4-5)', () => {
  const NOW = '2026-12-12T00:00:00.000Z'

  function mixedFixture() {
    const squareMap: LayerMap = {
      format: 'ucode-layer-map-v3', name: 'Square Realm', projection: 'equirectangular',
      bounds: { latMin: -5, latMax: 5, lonMin: -5, lonMax: 5 }, cols: 80, rows: 96,
      layers: [{
        id: 'terrain', name: 'Terrain', colour: 2,
        cells: [
          { col: 0, row: 0, pattern: 63, fg: 2, bg: 0, z: 100 },
          { col: 79, row: 95, pattern: 1, char: 'A', fg: 7, bg: 0 },
        ],
      }],
    }
    const readingMap: LayerMap = {
      format: 'ucode-layer-map-v3', name: 'Vault Reading', projection: 'equirectangular',
      bounds: { latMin: -90, latMax: 90, lonMin: -180, lonMax: 180 }, cols: 80, rows: 96,
      layers: [{
        id: 'terrain', name: 'Terrain', colour: 2, visible: false, opacity: 0.5, blendMode: 'multiply', locked: true,
        cells: [{ col: 1, row: 2, pattern: 21, char: '▌', fg: 6, bg: 1, z: -42 }],
      }],
    }
    const blitter = new BobBlitter()
    blitter.defineBob(createBobFromAscii('hero', [[
      '##  ',
      '#@@ ',
      '####',
    ]], { '#': 7, '@': 14 }))
    blitter.bob('hero', 6, 10, 0)
    blitter.setVelocity('hero', 1, 0)
    const entry: CharacterCatalogueEntry = {
      id: 'emoji:U+1F600', kind: 'emoji', version: 1, label: 'Emoji U+1F600', preview: '😀',
      grapheme: toGrapheme('😀'), metrics: { width: 1, height: 1, advance: 1 }, tags: ['emoji'],
      registers: ['square', 'reading'], rendering: 'platform-fallback',
      provenance: 'Unicode Standard', license: 'Unicode Data Files and Software License',
    }
    return exportUvoxV2({
      sourceVersion: '1.0.0-test', exportId: 'freeze-1', createdAt: NOW,
      layerMaps: [squareMap, readingMap],
      sprites: [{
        id: 'sprite-hero', name: 'Hero', widthDots: 4, heightDots: 3, register: 'square',
        frames: [{ durationMs: 83, cells: [{ col: 0, row: 0, char: '#', fg: 7, bg: 0 }] }],
      }],
      bobBlitter: blitter,
      teletextPages: [{
        page: 101, title: 'Index', date: '2026-12-12', header: 'Index',
        content: ['See page 102 for news'],
        fasttext: [{ color: 'red', label: 'Main', page: 100 }],
      }],
      interactionRegions: [{
        id: 'fasttext-0', bounds: { x: 0, y: 115, width: 57, height: 5 },
        action: { type: 'fasttext', index: 0 }, label: 'Main, page 100', role: 'link', focusOrder: 100,
      }],
      behaviorRefs: [{
        ref: 'beh-door-1', type: 'door',
        appliesTo: [{ ownerId: squareMap.name + '/equirectangular/-5,-5', kind: 'layerMapCell', col: 0, row: 0 }],
      }],
      stateRefs: [{ ref: 'state-clock', kind: 'clock', value: { hour: 12 } }],
      assets: [entry],
      placeRef: 'EARTH:SUR:L200-0',
    })
  }

  it('round-trips mixed square/reading maps, sprites, BOBs, regions, assets and geography', () => {
    const manifest = mixedFixture()
    expect(validateUvoxV2(manifest)).toEqual({ valid: true, problems: [] })
    expect(manifest.specVersion).toBe(1)
    expect(manifest.lattice.dotPx).toBe(4)
    expect(manifest.lattice.registers).toEqual({ square: { dotsW: 2, dotsH: 2 }, reading: { dotsW: 3, dotsH: 5 } })
    expect(manifest.sourceMaps).toHaveLength(2)
    expect(new Set(manifest.layerMaps.map(l => `${l.sourceMapId}/${l.id}`)).size).toBe(2)
    expect(manifest.geography.placeRef).toBe('EARTH:SUR:L200-0')
    expect(manifest.bobPlacements).toHaveLength(1)
    expect(manifest.bobPlacements[0]).toMatchObject({ bobId: 'hero', xDots: 6, yDots: 10, vxDotsPerStep: 1 })

    const imported = importUvoxV2(manifest)
    expect(imported.layerMaps).toHaveLength(2)
    expect(imported.layerMaps[0].layers[0].cells[0].z).toBe(100)
    expect(imported.layerMaps[1].layers[0].cells[0]).toMatchObject({ pattern: 21, char: '▌', z: -42 })
    expect(imported.layerMaps[1].layers[0].visible).toBe(false)
    expect(imported.bobs[0].frames[0].dots).toEqual(new Uint8Array([7, 7, 0, 0, 7, 14, 14, 0, 7, 7, 7, 7]))
    expect(imported.teletextPages[0].fasttext[0].page).toBe(100)
    expect(imported.interactionRegions[0].action).toEqual({ type: 'fasttext', index: 0 })
    expect(imported.assets[0].provenance).toBe('Unicode Standard')
    expect(imported.behaviorRefs[0].ref).toBe('beh-door-1')
    expect(imported.stateRefs[0].value).toEqual({ hour: 12 })

    const reexported = exportUvoxV2({
      sourceVersion: '1.0.0-test', exportId: 'freeze-1', createdAt: NOW,
      layerMaps: imported.layerMaps,
      sprites: manifest.sprites, bobs: manifest.bobs,
      teletextPages: imported.teletextPages,
      interactionRegions: imported.interactionRegions,
      behaviorRefs: imported.behaviorRefs, stateRefs: imported.stateRefs,
      placeRef: 'EARTH:SUR:L200-0',
    })
    expect(reexported.sourceMaps).toEqual(manifest.sourceMaps)
    const rebuilt = bobBlitterFromUvox(imported)
    expect(rebuilt.getInstance('hero')).toMatchObject({ x: 6, y: 10, vx: 1, activeFrame: 0 })
  })

  it('is deterministic: exporting twice yields identical fields', () => {
    const a = mixedFixture()
    const b = mixedFixture()
    expect(b).toEqual(a)
    expect(serializeUvoxV2(a)).toContain('"format": "uvox/2"')
  })

  it('rejects tampered lattices, out-of-grid cells and dangling references', () => {
    const good = mixedFixture() as unknown as Record<string, never>
    const cases: Array<[string, (m: any) => void]> = [
      ['lattice.dotPx', m => { m.lattice.dotPx = 8 }],
      ['lattice.registers.reading', m => { m.lattice.registers.reading.dotsW = 2 }],
      ['geography.layerGrid', m => { m.geography.layerGrid = { cols: 74, rows: 25 } }],
      ['cell out of grid', m => { m.sourceMaps[0].layers[0].cells.push({ col: 80, row: 0, pattern: 1 }) }],
      ['duplicate cell', m => { m.sourceMaps[0].layers[0].cells.push({ ...m.sourceMaps[0].layers[0].cells[0] }) }],
      ['pattern range', m => { m.sourceMaps[0].layers[0].cells[0].pattern = 64 }],
      ['dangling behaviorRef', m => { m.sourceMaps[0].layers[0].cells[0].behaviorRef = 'beh-missing' }],
      ['unknown behavior owner', m => { m.behaviorRefs[0].appliesTo[0].ownerId = 'no-such-map' }],
      ['unknown BOB placement', m => { m.bobPlacements[0].bobId = 'ghost' }],
      ['non-integer zIndex', m => { m.bobPlacements[0].zIndex = 1.5 }],
      ['bad BOB frame length', m => { m.bobs[0].frames[0].dots = [1, 2] }],
      ['duplicate layer id in one map', m => { m.sourceMaps[0].layers.push({ ...m.sourceMaps[0].layers[0] }) }],
    ]
    for (const [label, tamper] of cases) {
      const copy = structuredClone(good) as any
      tamper(copy)
      const result = validateUvoxV2(copy)
      expect(result.valid, label).toBe(false)
      expect(result.problems.length, label).toBeGreaterThan(0)
      expect(() => importUvoxV2(copy), label).toThrow(/Invalid uvox\/2 manifest/)
    }
  })

  it('migrated v1 manifests validate and import', () => {
    const v1: UvoxV1Manifest = {
      format: 'uvox/1.0', gridId: 'legacy-1', cols: 40, rows: 25, createdAt: '2024-01-01T00:00:00.000Z',
      cells: [
        { x: 0, y: 0, layer: 0, char: '#', fg: 2, bg: 0, coord: 'L340-0000-0000-0' },
        { x: 39, y: 24, layer: 0, char: 'A', fg: 7, bg: 0, coord: 'L340-2718-0000-0' },
      ],
    }
    const v2 = migrateUvoxV1ToV2(v1, { sourceVersion: '1.0.0-test', createdAt: NOW })
    expect(validateUvoxV2(v2).valid).toBe(true)
    expect(v2.provenance.migratedFrom).toBe('uvox/1.0')
    expect(v2.layerMaps[0].id).toBe('layer-0')
    expect(v2.layerMaps[0].register).toBe('reading')
    expect(v2.layerMaps[0].cells[0].pattern).toBe(charToPattern('#'))
    const imported = importUvoxV2(v2)
    expect(imported.layerMaps[0].name).toBe('legacy-1')
    expect(migrateUvoxV1ToV2(v1, { sourceVersion: '1.0.0-test', createdAt: NOW, exportId: 'x' })).toEqual(
      migrateUvoxV1ToV2(v1, { sourceVersion: '1.0.0-test', createdAt: NOW, exportId: 'x' }),
    )
  })

  it('round-trips additive bankId/zIndex, absent fields stay byte-identical (Sprint 6a)', () => {
    const blitter = new BobBlitter()
    blitter.defineBank(createSpriteBank('main', [
      createBobFromAscii('hero', [['##']], { '#': 7 }),
    ]))
    blitter.bob('hero', 2, 3, 0, { zIndex: 4 })

    const manifest = exportUvoxV2({
      sourceVersion: '1.0.0-test', exportId: 's6-1', createdAt: NOW, bobBlitter: blitter,
    })
    expect(manifest.specVersion).toBe(1) // additive: spec version unchanged
    expect(manifest.bobs[0].bankId).toBe('main')
    expect(manifest.bobPlacements[0].zIndex).toBe(4)
    expect(validateUvoxV2(manifest).valid).toBe(true)

    const rebuilt = bobBlitterFromUvox(importUvoxV2(manifest))
    expect(rebuilt.getBank('main')).toBeDefined()
    expect(rebuilt.getInstance('hero')).toMatchObject({ x: 2, y: 3, zIndex: 4, bankId: 'main' })

    // Pre-6a shape (no bankId/zIndex) is unchanged and still validates.
    const plain = exportUvoxV2({
      sourceVersion: '1.0.0-test', exportId: 's6-2', createdAt: NOW,
      bobs: [{ id: 'solo', widthDots: 1, heightDots: 1, frames: [{ widthDots: 1, heightDots: 1, dots: [1] }] }],
    })
    expect(plain.bobs[0]).toEqual({
      id: 'solo', widthDots: 1, heightDots: 1,
      frames: [{ widthDots: 1, heightDots: 1, dots: [1] }],
    })
    expect(validateUvoxV2(plain).valid).toBe(true)
  })
})