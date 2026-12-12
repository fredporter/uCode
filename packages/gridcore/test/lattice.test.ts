import { describe, expect, it } from 'vitest'
import {
  SQUARE_CELL,
  TALL_CELL,
  registerDotsH,
  registerDotsW,
} from '../src/coordinates/dot'
import {
  cellRegisterOf,
  dotRectFromLatticeRect,
  freeRectFromDotRect,
  isLatticeRegister,
  latticeRegisterDots,
  latticeRegisterOf,
} from '../src/lattice'

describe('Sprint 4 lattice promotion (S4-1)', () => {
  it("spells the 3x5 register 'reading' at interchange level, 'tall' at cell level", () => {
    expect(latticeRegisterOf('tall')).toBe('reading')
    expect(latticeRegisterOf('square')).toBe('square')
    expect(latticeRegisterOf(TALL_CELL)).toBe('reading')
    expect(latticeRegisterOf(SQUARE_CELL)).toBe('square')
    expect(cellRegisterOf('reading')).toBe(TALL_CELL)
    expect(cellRegisterOf('square').name).toBe('square')
  })

  it('reports dot sizes from the register objects, never restated numbers', () => {
    expect(latticeRegisterDots('square')).toEqual({ w: registerDotsW(SQUARE_CELL), h: registerDotsH(SQUARE_CELL) })
    expect(latticeRegisterDots('reading')).toEqual({ w: registerDotsW(TALL_CELL), h: registerDotsH(TALL_CELL) })
    // The settled measures themselves:
    expect(latticeRegisterDots('square')).toEqual({ w: 2, h: 2 })
    expect(latticeRegisterDots('reading')).toEqual({ w: 3, h: 5 })
  })

  it('converts free rectangles between DotRect and LatticeRect spellings losslessly', () => {
    const dots = { x: 6, y: 10, w: 24, h: 40 }
    const free = freeRectFromDotRect(dots)
    expect(free).toEqual({ x: 6, y: 10, width: 24, height: 40 })
    expect(dotRectFromLatticeRect(free)).toEqual(dots)
  })

  it('accepts only the lattice register spellings', () => {
    expect(isLatticeRegister('square')).toBe(true)
    expect(isLatticeRegister('reading')).toBe(true)
    expect(isLatticeRegister('tall')).toBe(false)
    expect(isLatticeRegister('wide')).toBe(false)
    expect(isLatticeRegister(3)).toBe(false)
  })
})
