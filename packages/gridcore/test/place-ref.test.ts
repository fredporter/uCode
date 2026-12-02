import { describe, expect, it } from 'vitest'
import { formatPlaceRef, parsePlaceRef, placeRefProblem, samePlace } from '../src/world/place-ref'

describe('PlaceRef parsing', () => {
  it('reads anchor, space, level and UID', () => {
    expect(parsePlaceRef('EARTH:SUR:L200-5533')).toEqual({
      anchor: 'EARTH', space: 'SUR', level: 200, uid: '5533',
    })
    expect(parsePlaceRef('GAME:VRT:L400-0A33')).toEqual({
      anchor: 'GAME', space: 'VRT', level: 400, uid: '0A33',
    })
  })

  it('round-trips through the formatter', () => {
    for (const value of ['EARTH:SUR:L200-5533', 'GAME:VRT:L300-F', 'EARTH:SUR:L800-0123456789']) {
      expect(formatPlaceRef(parsePlaceRef(value)!)).toBe(value)
    }
  })

  it('refuses to format something that would not parse', () => {
    expect(() => formatPlaceRef({ anchor: 'earth', space: 'SUR', level: 200, uid: '5533' }))
      .toThrow(/uppercase/)
    expect(() => formatPlaceRef({ anchor: 'EARTH', space: 'SUR', level: 250, uid: '5533' }))
      .toThrow(/multiple of 100/)
  })
})

describe('PlaceRef rejections', () => {
  it('names the retired vertical suffix instead of calling it invalid', () => {
    expect(placeRefProblem('EARTH:SUR:L300-AJ11-Z1')).toMatch(/retired.*uCodePlus/)
    expect(placeRefProblem('GAME:VRT:L200-BB05-Z-2')).toMatch(/retired/)
    expect(parsePlaceRef('EARTH:SUR:L300-AJ11-Z1')).toBeNull()
  })

  it('rejects a level that is not a scale band', () => {
    // The March note's own example: 420 was never a level the parser accepted.
    expect(placeRefProblem('GAME:VRT:L420-BB05')).toMatch(/multiple of 100/)
  })

  it('rejects case changes, unknown spaces and wrong shapes', () => {
    expect(placeRefProblem('earth:SUR:L200-5533')).toMatch(/uppercase/)
    expect(placeRefProblem('EARTH:sur:L200-5533')).toMatch(/space .* must be one of SUR, VRT/)
    expect(placeRefProblem('EARTH:SUR:L200')).toMatch(/expected ANCHOR/)
    expect(placeRefProblem('nonsense')).toMatch(/expected ANCHOR/)
  })

  it('explains why K is not a UID character', () => {
    // childWorldAddresses still emits these; the decoder cannot accept them.
    expect(placeRefProblem('EARTH:SUR:L200-KKCC')).toMatch(/G-Z cannot carry whole fractal steps/)
    expect(placeRefProblem('EARTH:SUR:L200-01234567890')).toMatch(/1\.\.10 characters/)
  })
})

describe('place identity', () => {
  it('matches by anchor, space and UID prefix, not by level', () => {
    const fine = parsePlaceRef('EARTH:SUR:L400-5533')!
    const coarse = parsePlaceRef('EARTH:SUR:L200-55')!
    expect(samePlace(fine, coarse)).toBe(true)
    expect(samePlace(fine, parsePlaceRef('GAME:VRT:L400-5533')!)).toBe(false)
    expect(samePlace(fine, parsePlaceRef('EARTH:SUR:L400-56')!)).toBe(false)
  })
})
