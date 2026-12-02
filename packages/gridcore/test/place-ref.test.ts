import { describe, expect, it } from 'vitest'
import { formatPlaceRef, parsePlaceRef, placeRefProblem, samePlace } from '../src/world/place-ref'

describe('PlaceRef parsing', () => {
  it('reads anchor, space, level and UID', () => {
    expect(parsePlaceRef('EARTH:SUR:L200-2013')).toEqual({
      anchor: 'EARTH', space: 'SUR', level: 200, uid: '2013',
    })
    expect(parsePlaceRef('GAME:VRT:L400-2')).toEqual({
      anchor: 'GAME', space: 'VRT', level: 400, uid: '2',
    })
  })

  it('treats a missing UID as the root of the extent', () => {
    expect(parsePlaceRef('EARTH:SUR:L200')).toEqual({ anchor: 'EARTH', space: 'SUR', level: 200, uid: '' })
    expect(formatPlaceRef({ anchor: 'EARTH', space: 'SUR', level: 200, uid: '' })).toBe('EARTH:SUR:L200')
  })

  it('round-trips through the formatter', () => {
    for (const value of ['EARTH:SUR:L200-2013', 'GAME:VRT:L300-1', 'EARTH:SUR:L200']) {
      expect(formatPlaceRef(parsePlaceRef(value)!)).toBe(value)
    }
  })

  it('refuses to format something that would not parse', () => {
    expect(() => formatPlaceRef({ anchor: 'earth', space: 'SUR', level: 200, uid: '2013' }))
      .toThrow(/uppercase/)
    expect(() => formatPlaceRef({ anchor: 'EARTH', space: 'SUR', level: 250, uid: '2013' }))
      .toThrow(/multiple of 100/)
  })
})

describe('PlaceRef rejections', () => {
  it('names the retired vertical suffix instead of calling it invalid', () => {
    expect(placeRefProblem('EARTH:SUR:L300-2013-Z1')).toMatch(/retired.*uCodePlus/)
    expect(placeRefProblem('GAME:VRT:L200-22-Z-2')).toMatch(/retired/)
    expect(parsePlaceRef('EARTH:SUR:L300-2013-Z1')).toBeNull()
  })

  it('rejects a level that is not a scale band', () => {
    // The March note's own example: 420 was never a level the parser accepted.
    expect(placeRefProblem('GAME:VRT:L420-22')).toMatch(/multiple of 100/)
  })

  it('rejects case changes, unknown spaces and wrong shapes', () => {
    expect(placeRefProblem('earth:SUR:L200-2013')).toMatch(/uppercase/)
    expect(placeRefProblem('EARTH:sur:L200-2013')).toMatch(/space .* must be one of SUR, VRT/)
    expect(placeRefProblem('nonsense')).toMatch(/expected ANCHOR/)
  })

  it('explains that a UID is quadrant digits only', () => {
    // childWorldAddresses still emits strings like KKCC; the decoder cannot accept them.
    expect(placeRefProblem('EARTH:SUR:L200-KKCC')).toMatch(/not a quadrant digit; the UID uses 0123/)
    expect(placeRefProblem(`EARTH:SUR:L200-${'1'.repeat(21)}`)).toMatch(/0\.\.20 characters/)
  })
})

describe('place identity', () => {
  it('matches by anchor, space and UID prefix, not by level', () => {
    const fine = parsePlaceRef('EARTH:SUR:L400-2013')!
    const coarse = parsePlaceRef('EARTH:SUR:L200-20')!
    expect(samePlace(fine, coarse)).toBe(true)
    expect(samePlace(fine, parsePlaceRef('GAME:VRT:L400-2013')!)).toBe(false)
    expect(samePlace(fine, parsePlaceRef('EARTH:SUR:L400-2012')!)).toBe(false)
  })
})
