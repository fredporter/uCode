import { describe, expect, it } from 'vitest'
import {
  cellSpanDegrees,
  decodeUid,
  encodeUid,
  isUid,
  levelExtent,
  parentUid,
  uidContains,
  uidDivisions,
  uidSteps,
} from '../src/world/uid'

describe('UID shape', () => {
  it('carries two fractal steps per character', () => {
    expect(uidSteps('5')).toBe(2)
    expect(uidSteps('5533')).toBe(8)
    expect(uidDivisions('5')).toBe(4)
    expect(uidDivisions('5533')).toBe(256)
  })

  it('accepts only the sixteen characters that keep truncation on a step boundary', () => {
    expect(isUid('5')).toBe(true)
    expect(isUid('5533')).toBe(true)
    expect(isUid('ABCDEF0123')).toBe(true)
    // G is 16 and would need a fifth bit, so it cannot be a half-step character.
    expect(isUid('G')).toBe(false)
    expect(isUid('')).toBe(false)
    expect(isUid('ABCDEF01234')).toBe(false)
    expect(isUid('abc')).toBe(false)
  })
})

describe('UID round trip', () => {
  it('decodes what it encoded, at every length', () => {
    for (const length of [1, 2, 3, 6, 10]) {
      const last = 4 ** length - 1
      const middle = Math.floor(last / 2)
      for (const [x, y] of [[0, 0], [last, last], [middle, middle], [Math.min(3, last), Math.min(7, last)]]) {
        const uid = encodeUid(x, y, length)
        expect(uid).toHaveLength(length)
        const decoded = decodeUid(uid, { level: 200 })
        expect([decoded.xIndex, decoded.yIndex]).toEqual([x, y])
        expect(decoded.divisions).toBe(4 ** length)
      }
    }
  })

  it('refuses indices outside the length it is asked for', () => {
    expect(() => encodeUid(4, 0, 1)).toThrow(/0\.\.3/)
    expect(() => encodeUid(-1, 0, 2)).toThrow(/0\.\.15/)
    expect(() => encodeUid(0, 0, 0)).toThrow(/1\.\.10/)
    expect(() => encodeUid(0, 0, 11)).toThrow(/1\.\.10/)
    expect(() => encodeUid(1.5, 0, 2)).toThrow(/integers/)
  })
})

describe('truncation is ancestry', () => {
  it('drops exactly one character to get the parent', () => {
    expect(parentUid('5533')).toBe('553')
    expect(parentUid('5')).toBeNull()
  })

  it('encloses the finer cell, by prefix', () => {
    const child = decodeUid('553', { level: 200 })
    const parent = decodeUid('55', { level: 200 })
    expect(uidContains('55', '553')).toBe(true)
    expect(uidContains('553', '55')).toBe(false)
    expect(parent.bounds.lonMin).toBeLessThanOrEqual(child.bounds.lonMin)
    expect(parent.bounds.lonMax).toBeGreaterThanOrEqual(child.bounds.lonMax)
    expect(parent.bounds.latMin).toBeLessThanOrEqual(child.bounds.latMin)
    expect(parent.bounds.latMax).toBeGreaterThanOrEqual(child.bounds.latMax)
  })
})

describe('resolution', () => {
  it('matches the published table at L200', () => {
    const span = (uid: string) => cellSpanDegrees(decodeUid(uid, { level: 200 })).lon
    expect(span('5')).toBeCloseTo(90, 6)
    expect(span('553')).toBeCloseTo(5.625, 6)
    expect(span('553311')).toBeCloseTo(0.087890625, 9)
    expect(span('5533112233')).toBeCloseTo(360 / 1_048_576, 9)
  })

  it('only knows an extent for L200, because a deeper level is whichever quadrant the UID picks', () => {
    expect(levelExtent(200)).toEqual({ lonMin: -180, lonMax: 180, latMin: -90, latMax: 90 })
    // A tidy 360/2^n box here would have put every L300 address in the north-east quadrant,
    // which excludes Australia (lon 110-155).
    expect(() => levelExtent(300)).toThrow(/quadrant of L200/)
    expect(() => decodeUid('5', { level: 300 })).toThrow(/pass it explicitly/)
    // With the parent tile supplied, a deep address decodes normally.
    const australia = { lonMin: 110, lonMax: 155, latMin: -45, latMax: -10 }
    expect(decodeUid('5', { level: 300, extent: australia }).bounds.lonMin).toBeGreaterThanOrEqual(110)
  })

  it('refuses a level that is not a scale band, and L100 without an extent', () => {
    expect(() => levelExtent(420)).toThrow(/multiple of 100/)
    expect(() => levelExtent(100)).toThrow(/system band/)
    expect(() => decodeUid('5', { level: 100 })).toThrow(/system band/)
    // An explicit extent makes L100 decodable — a system canvas, not a body.
    expect(decodeUid('5', { level: 100, extent: { lonMin: 0, lonMax: 8, latMin: 0, latMax: 8 } }).divisions).toBe(4)
  })
})

describe('projection into the canvas', () => {
  it('places a cell in the 80 × 96 grid and the 120 × 160 dot grid', () => {
    const corner = decodeUid('0', { level: 200 })
    expect(corner.cell).toEqual({ col: 0, row: 0 })
    expect(corner.dot).toEqual({ x: 0, y: 0 })

    // '5' is xIndex 3 of 4 with yIndex 0: the east edge, in the northern row — column 60 of
    // 80, dot 90 of 120. '3' is the diagonal cell, so it lands in the middle.
    const east = decodeUid('5', { level: 200 })
    expect(east.cell.col).toBe(60)
    expect(east.dot.x).toBe(90)
    expect(decodeUid('3', { level: 200 }).cell.col).toBe(40)

    // Only a longer UID reaches the last cell.
    const fine = decodeUid('FFFFFF', { level: 200 })
    expect(fine.cell).toEqual({ col: 79, row: 95 })
    expect(fine.dot).toEqual({ x: 119, y: 159 })
  })

  it('runs rows south from the northern edge', () => {
    const north = decodeUid('0', { level: 200 })
    const south = decodeUid('A', { level: 200 })
    expect(north.bounds.latMax).toBeCloseTo(90, 6)
    expect(south.bounds.latMin).toBeCloseTo(-90, 6)
    expect(south.cell.row).toBe(72)
  })

  it('decodes inside an explicit tile rather than a globe', () => {
    const tile = { lonMin: 110, lonMax: 155, latMin: -45, latMax: -10 }
    const decoded = decodeUid('5', { level: 200, extent: tile })
    expect(decoded.bounds.lonMin).toBeGreaterThanOrEqual(tile.lonMin)
    expect(decoded.bounds.lonMax).toBeLessThanOrEqual(tile.lonMax)
    expect(decoded.bounds.latMin).toBeGreaterThanOrEqual(tile.latMin)
    expect(cellSpanDegrees(decoded).lon).toBeCloseTo((155 - 110) / 4, 9)
  })
})
