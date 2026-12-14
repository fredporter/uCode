import { describe, expect, it } from 'vitest'
import {
  COARSE_REGION_EXPANSION_DOTS,
  FOCUS_VISIBLE_STYLE,
  FORCED_COLOUR_BACKGROUND,
  FORCED_COLOUR_PALETTE,
  MIN_COARSE_TARGET_PX,
  REGISTER_DOTS,
  SURFACE_FORKS,
  SURFACE_LATTICE,
  SURFACE_MATRIX_SIZES,
  coarseTargetSize,
  focusOutlineColor,
  forcedColourColors,
  mediaQueryMatches,
  meetsCoarseTarget,
  surfaceGeometry,
} from '../src/interaction/surface-contract'

describe('F5 surface contract (CP3)', () => {
  it('tiles the pinned 16:9 lattice in both registers', () => {
    const reading = surfaceGeometry('reading')
    expect(reading.cols).toBe(74)
    expect(reading.rows).toBe(25)
    expect(reading.widthDots).toBe(SURFACE_LATTICE.widthDots)
    expect(reading.heightDots).toBe(SURFACE_LATTICE.heightDots)
    expect(reading.aspectRatio).toBeCloseTo(16 / 9, 2)
    const square = surfaceGeometry('square')
    // 222/2=111 cols; 125/2 floors to 62 rows (124 dots) — ~16:9.
    expect(square.cols).toBe(111)
    expect(square.rows).toBe(62)
    expect(square.aspectRatio).toBeCloseTo(16 / 9, 1)
    expect(REGISTER_DOTS.square).toEqual({ w: 2, h: 2 })
    expect(REGISTER_DOTS.reading).toEqual({ w: 3, h: 5 })
  })

  it('pins 16:9 desktop/touch matrix sizes', () => {
    for (const size of SURFACE_MATRIX_SIZES) {
      expect(size.width / size.height).toBeCloseTo(16 / 9, 5)
    }
    expect(SURFACE_MATRIX_SIZES.map((s) => s.name)).toEqual(['desktop', 'touch', 'narrow'])
    expect(COARSE_REGION_EXPANSION_DOTS).toBe(1)
  })

  it('enforces the 44px coarse-pointer minimum', () => {
    expect(MIN_COARSE_TARGET_PX).toBe(44)
    expect(coarseTargetSize({ widthPx: 20, heightPx: 20 }, true)).toEqual({ widthPx: 44, heightPx: 44 })
    expect(coarseTargetSize({ widthPx: 20, heightPx: 20 }, false)).toEqual({ widthPx: 20, heightPx: 20 })
    expect(coarseTargetSize({ widthPx: 60, heightPx: 10 }, true)).toEqual({ widthPx: 60, heightPx: 44 })
    expect(meetsCoarseTarget({ widthPx: 44, heightPx: 44 })).toBe(true)
    expect(meetsCoarseTarget({ widthPx: 44, heightPx: 43 })).toBe(false)
  })

  it('reads media probes safely', () => {
    expect(mediaQueryMatches(() => ({ matches: true }))).toBe(true)
    expect(mediaQueryMatches(() => null)).toBe(false)
    expect(mediaQueryMatches(() => { throw new Error('no media') })).toBe(false)
  })

  it('maps colours under forced-colour scheme and leaves them untouched otherwise', () => {
    expect(FORCED_COLOUR_PALETTE).toHaveLength(8)
    expect(forcedColourColors('none', '#fff', '#000')).toEqual({ fg: '#fff', bg: '#000' })
    expect(forcedColourColors('active', '#fff', '#000')).toEqual({ fg: 'CanvasText', bg: FORCED_COLOUR_BACKGROUND })
    expect(focusOutlineColor('active', false)).toBe('Highlight')
    expect(focusOutlineColor('active', true)).toBe('HighlightText')
    expect(focusOutlineColor('none', false)).toContain('255,255,255')
    expect(focusOutlineColor('none', true)).toContain('255,255,0')
  })

  it('pins a keyboard-visible focus outline', () => {
    expect(FOCUS_VISIBLE_STYLE.outlineWidth).toBe('2px')
    expect(FOCUS_VISIBLE_STYLE.outlineStyle).toBe('solid')
  })

  it('registers every remaining fork with a reason and an existing test', () => {
    const ids = SURFACE_FORKS.map((fork) => fork.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const fork of SURFACE_FORKS) {
      expect(fork.reason.length).toBeGreaterThan(40)
      expect(fork.test).toMatch(/^packages\/(gridcore|viewport-renderer)\/test\/.+\.test\.ts$/)
    }
    expect(ids).toContain('remote-pty-byte-stream')
    expect(ids).toContain('classic-mode7-geometry')
    expect(ids).toContain('capsule-runtime-boundary')
  })
})
