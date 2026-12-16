import { describe, expect, it } from 'vitest'
import {
  UVOX_V2_FORMAT,
  validateUvoxV2,
  type UvoxV2Manifest,
} from '../src/uvox/v2'

function minimalManifest(): UvoxV2Manifest {
  return {
    format: UVOX_V2_FORMAT,
    exportId: 'test-export-123',
    createdAt: new Date().toISOString(),
    sourceVersion: '1.0.0-test',
    geography: {
      projection: 'equirectangular',
      bounds: { latMin: -90, latMax: 90, lonMin: -180, lonMax: 180 },
      layerGrid: { cols: 80, rows: 96 },
      worldLevelStep: 100,
      firstSurfaceLevel: 200,
    },
    provenance: { exportedBy: 'test' },
    layerMaps: [],
    sprites: [],
    bobs: [],
    bobPlacements: [],
    teletextPages: [],
    interactionRegions: [],
    behaviorRefs: [],
  }
}

describe('uvox/2 schema', () => {
  it('defines the correct format constant', () => {
    expect(UVOX_V2_FORMAT).toBe('uvox/2')
  })

  it('validates a minimal manifest', () => {
    const manifest = minimalManifest()
    const result = validateUvoxV2(manifest)
    expect(result.valid).toBe(true)
    expect(result.errors).toHaveLength(0)
  })

  it('rejects invalid format', () => {
    const manifest = { ...minimalManifest(), format: 'uvox/1.0' as any }
    const result = validateUvoxV2(manifest)
    expect(result.valid).toBe(false)
    expect(result.errors.some(e => e.includes('format'))).toBe(true)
  })

  it('requires exportId', () => {
    const manifest = { ...minimalManifest(), exportId: 123 as any }
    const result = validateUvoxV2(manifest)
    expect(result.valid).toBe(false)
    expect(result.errors.some(e => e.includes('exportId'))).toBe(true)
  })

  it('requires createdAt', () => {
    const manifest = { ...minimalManifest(), createdAt: 123 as any }
    const result = validateUvoxV2(manifest)
    expect(result.valid).toBe(false)
    expect(result.errors.some(e => e.includes('createdAt'))).toBe(true)
  })

  it('requires sourceVersion', () => {
    const manifest = { ...minimalManifest(), sourceVersion: 123 as any }
    const result = validateUvoxV2(manifest)
    expect(result.valid).toBe(false)
    expect(result.errors.some(e => e.includes('sourceVersion'))).toBe(true)
  })

  it('requires geography', () => {
    const manifest = { ...minimalManifest(), geography: null as any }
    const result = validateUvoxV2(manifest)
    expect(result.valid).toBe(false)
    expect(result.errors.some(e => e.includes('geography'))).toBe(true)
  })

  it('requires provenance', () => {
    const manifest = { ...minimalManifest(), provenance: null as any }
    const result = validateUvoxV2(manifest)
    expect(result.valid).toBe(false)
    expect(result.errors.some(e => e.includes('provenance'))).toBe(true)
  })

  it('requires layerMaps array', () => {
    const manifest = { ...minimalManifest(), layerMaps: 'not-array' as any }
    const result = validateUvoxV2(manifest)
    expect(result.valid).toBe(false)
    expect(result.errors.some(e => e.includes('layerMaps'))).toBe(true)
  })

  it('requires sprites array', () => {
    const manifest = { ...minimalManifest(), sprites: 'not-array' as any }
    const result = validateUvoxV2(manifest)
    expect(result.valid).toBe(false)
    expect(result.errors.some(e => e.includes('sprites'))).toBe(true)
  })

  it('requires bobs array', () => {
    const manifest = { ...minimalManifest(), bobs: 'not-array' as any }
    const result = validateUvoxV2(manifest)
    expect(result.valid).toBe(false)
    expect(result.errors.some(e => e.includes('bobs'))).toBe(true)
  })

  it('requires bobPlacements array', () => {
    const manifest = { ...minimalManifest(), bobPlacements: 'not-array' as any }
    const result = validateUvoxV2(manifest)
    expect(result.valid).toBe(false)
    expect(result.errors.some(e => e.includes('bobPlacements'))).toBe(true)
  })

  it('requires teletextPages array', () => {
    const manifest = { ...minimalManifest(), teletextPages: 'not-array' as any }
    const result = validateUvoxV2(manifest)
    expect(result.valid).toBe(false)
    expect(result.errors.some(e => e.includes('teletextPages'))).toBe(true)
  })

  it('requires interactionRegions array', () => {
    const manifest = { ...minimalManifest(), interactionRegions: 'not-array' as any }
    const result = validateUvoxV2(manifest)
    expect(result.valid).toBe(false)
    expect(result.errors.some(e => e.includes('interactionRegions'))).toBe(true)
  })

  it('requires behaviorRefs array', () => {
    const manifest = { ...minimalManifest(), behaviorRefs: 'not-array' as any }
    const result = validateUvoxV2(manifest)
    expect(result.valid).toBe(false)
    expect(result.errors.some(e => e.includes('behaviorRefs'))).toBe(true)
  })
})