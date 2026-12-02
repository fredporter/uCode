import { describe, expect, it } from 'vitest'
import {
  cellSpanDegrees,
  childUids,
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
  it('is one fractal step per character, and the empty UID is the root', () => {
    expect(uidSteps('')).toBe(0)
    expect(uidSteps('2')).toBe(1)
    expect(uidSteps('2013')).toBe(4)
    expect(uidDivisions('')).toBe(1)
    expect(uidDivisions('2')).toBe(2)
    expect(uidDivisions('2013')).toBe(16)
  })

  it('accepts only the four quadrant digits, up to 20 deep', () => {
    expect(isUid('')).toBe(true)
    expect(isUid('0')).toBe(true)
    expect(isUid('2013')).toBe(true)
    expect(isUid('4')).toBe(false)
    expect(isUid('A')).toBe(false)
    expect(isUid('1'.repeat(20))).toBe(true)
    expect(isUid('1'.repeat(21))).toBe(false)
  })
})

describe('UID round trip', () => {
  it('decodes what it encoded, at every length', () => {
    for (const length of [0, 1, 2, 4, 10, 20]) {
      const last = 2 ** length - 1
      const middle = Math.floor(last / 2)
      for (const [x, y] of [[0, 0], [last, last], [middle, middle], [Math.min(1, last), 0]]) {
        const uid = encodeUid(x, y, length)
        expect(uid).toHaveLength(length)
        const decoded = decodeUid(uid, { level: 200 })
        expect([decoded.xIndex, decoded.yIndex]).toEqual([x, y])
        expect(decoded.divisions).toBe(2 ** length)
      }
    }
  })

  it('refuses indices outside the length it is asked for', () => {
    expect(() => encodeUid(2, 0, 1)).toThrow(/0\.\.1/)
    expect(() => encodeUid(-1, 0, 2)).toThrow(/0\.\.3/)
    expect(() => encodeUid(0, 0, 21)).toThrow(/0\.\.20/)
    expect(() => encodeUid(0.5, 0, 2)).toThrow(/integers/)
  })
})

describe('the 2 × 2 fractal', () => {
  it('appends a character to descend, drops one to climb', () => {
    expect(parentUid('2013')).toBe('201')
    expect(parentUid('2')).toBe('')
    expect(parentUid('')).toBeNull()
    expect(childUids('')).toEqual(['0', '1', '2', '3'])
    expect(childUids('2')).toEqual(['20', '21', '22', '23'])
    expect(() => childUids('1'.repeat(20))).toThrow(/maximum length/)
  })

  it('encloses the finer cell, by prefix, with the root enclosing everything', () => {
    const child = decodeUid('201', { level: 200 })
    const parent = decodeUid('20', { level: 200 })
    expect(uidContains('20', '201')).toBe(true)
    expect(uidContains('201', '20')).toBe(false)
    expect(uidContains('', '201')).toBe(true)
    expect(parent.bounds.lonMin).toBeLessThanOrEqual(child.bounds.lonMin)
    expect(parent.bounds.lonMax).toBeGreaterThanOrEqual(child.bounds.lonMax)
    expect(parent.bounds.latMin).toBeLessThanOrEqual(child.bounds.latMin)
    expect(parent.bounds.latMax).toBeGreaterThanOrEqual(child.bounds.latMax)
  })
})

describe('resolution', () => {
  it('halves per character, so a level step and a character are the same size', () => {
    const span = (uid: string) => cellSpanDegrees(decodeUid(uid, { level: 200 })).lon
    expect(span('')).toBeCloseTo(360, 9)
    expect(span('2')).toBeCloseTo(180, 9)
    expect(span('20')).toBeCloseTo(90, 9)
    expect(span('2013')).toBeCloseTo(22.5, 9)
    expect(span('1'.repeat(20))).toBeCloseTo(360 / 1_048_576, 9)
  })

  it('only knows an extent for L200, because a deeper level is whichever quadrant the UID picks', () => {
    expect(levelExtent(200)).toEqual({ lonMin: -180, lonMax: 180, latMin: -90, latMax: 90 })
    // A tidy 360/2^n box here would have put every L300 address in the north-east quadrant,
    // which excludes Australia (lon 110-155).
    expect(() => levelExtent(300)).toThrow(/quadrant of L200/)
    expect(() => decodeUid('2', { level: 300 })).toThrow(/pass it explicitly/)
    const australia = { lonMin: 110, lonMax: 155, latMin: -45, latMax: -10 }
    expect(decodeUid('2', { level: 300, extent: australia }).bounds.lonMin).toBeGreaterThanOrEqual(110)
  })
})

describe('projection into the canvas', () => {
  it('places a cell in the 80 × 96 grid and the 120 × 160 dot grid', () => {
    expect(decodeUid('', { level: 200 }).cell).toEqual({ col: 0, row: 0 })
    // Quadrant 0 is north-west, 1 north-east, 2 south-west, 3 south-east.
    expect(decodeUid('1', { level: 200 }).cell).toEqual({ col: 40, row: 0 })
    expect(decodeUid('2', { level: 200 }).cell).toEqual({ col: 0, row: 48 })
    expect(decodeUid('3', { level: 200 }).cell).toEqual({ col: 40, row: 48 })
    expect(decodeUid('1', { level: 200 }).dot).toEqual({ x: 60, y: 0 })
  })

  it('reaches the last cell only with enough characters', () => {
    const east = decodeUid('1'.repeat(10), { level: 200 })
    expect(east.cell.col).toBe(79)
    expect(east.dot.x).toBe(119)
    const south = decodeUid('3'.repeat(10), { level: 200 })
    expect(south.cell.row).toBe(95)
    expect(south.dot.y).toBe(159)
  })

  it('runs rows south from the northern edge', () => {
    expect(decodeUid('0', { level: 200 }).bounds.latMax).toBeCloseTo(90, 9)
    expect(decodeUid('2', { level: 200 }).bounds.latMin).toBeCloseTo(-90, 9)
  })

  it('decodes inside an explicit tile rather than a globe', () => {
    const tile = { lonMin: 110, lonMax: 155, latMin: -45, latMax: -10 }
    const decoded = decodeUid('2', { level: 200, extent: tile })
    expect(decoded.bounds.lonMin).toBeGreaterThanOrEqual(tile.lonMin)
    expect(decoded.bounds.lonMax).toBeLessThanOrEqual(tile.lonMax)
    expect(cellSpanDegrees(decoded).lon).toBeCloseTo((155 - 110) / 2, 9)
  })
})
