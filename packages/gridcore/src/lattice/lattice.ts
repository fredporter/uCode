/**
 * Lattice types — Sprint 4 promotion (S4-1).
 *
 * The lattice is the coordinate space every render and interchange model
 * derives from (`docs/UCODE_DELIVERY_SPRINTS_2026.md` Sprint 4; locked
 * `docs/UCODE_ARCHITECTURE.md` "Lattice-first GridCore"):
 *
 * - 1 **dot** = 4×4 device pixels (`DOT_PX`, `coordinates/dot.ts`);
 * - **square register** = 2×2 dots — terminal, gaming, maps, sprites;
 * - **reading register** = 3×5 dots — Teletext / vault reading.
 *
 * This module promotes the scattered spellings to named, exported types:
 * `LatticeRegister` bridges `CellRegisterName` (`'square' | 'tall'`) and
 * `CharacterRegister` (`'square' | 'reading'`) — `'tall'` and `'reading'`
 * are the same 3×5-dot register at two layers of the stack. Conversions to
 * and from the existing runtime types live here too, so interchange code
 * (uvox/2) never re-derives dot sizes locally.
 *
 * `DotRect` (`w`/`h`) and `LatticeRect` (`width`/`height`, interaction
 * regions) are the same free-rectangle concept in two field spellings;
 * `freeRectFromDotRect` / `dotRectFromLatticeRect` convert without loss.
 * Sprites and BOBs occupy free lattice rectangles and may move at pixel
 * resolution without redefining the cell registers.
 */

import {
  CELL_REGISTERS,
  TALL_CELL,
  registerDotsH,
  registerDotsW,
  type CellRegister,
  type CellRegisterName,
  type DotPoint,
  type DotRect,
} from '../coordinates/dot'
import type { LatticeRect } from '../interaction/regions'

/** The 3×5-dot register's interchange name (`'tall'` at the cell layer). */
export type ReadingRegisterName = 'reading'

/** Interchange spelling of every cell register: square 2×2, reading 3×5. */
export type LatticeRegister = 'square' | ReadingRegisterName

/** Runtime register name → lattice register (`'tall'` reads as `'reading'`). */
export function latticeRegisterOf(reg: CellRegisterName | CellRegister): LatticeRegister {
  const name = typeof reg === 'string' ? reg : reg.name
  return name === 'tall' ? 'reading' : 'square'
}

/** Lattice register → the runtime `CellRegister` object (single source of truth). */
export function cellRegisterOf(reg: LatticeRegister): CellRegister {
  return reg === 'reading' ? TALL_CELL : CELL_REGISTERS.square
}

/** Dot size of a lattice register: square 2×2, reading 3×5. */
export function latticeRegisterDots(reg: LatticeRegister): { w: number; h: number } {
  const cell = cellRegisterOf(reg)
  return { w: registerDotsW(cell), h: registerDotsH(cell) }
}

/** A free lattice rectangle in interchange spelling (`width`/`height`). */
export type FreeLatticeRect = LatticeRect

/** `DotRect` (`w`/`h`) → free lattice rectangle (`width`/`height`), lossless. */
export function freeRectFromDotRect(rect: DotRect): FreeLatticeRect {
  return { x: rect.x, y: rect.y, width: rect.w, height: rect.h }
}

/** Free lattice rectangle (`width`/`height`) → `DotRect` (`w`/`h`), lossless. */
export function dotRectFromLatticeRect(rect: LatticeRect): DotRect {
  return { x: rect.x, y: rect.y, w: rect.width, h: rect.height }
}

/** A point in dot-lattice coordinates (alias of `DotPoint` for interchange code). */
export type LatticeDotPoint = DotPoint

/** Whether a value names a lattice register. */
export function isLatticeRegister(value: unknown): value is LatticeRegister {
  return value === 'square' || value === 'reading'
}
