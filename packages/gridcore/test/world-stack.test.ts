import { describe, expect, it } from 'vitest'
import { createBuffer } from '../src/buffer/cell'
import {
  adoptWorldStackV1, adoptWorldStackV2, childWorldAddresses, createWorldGrid, createWorldStack,
  deserializeWorldStack, formatWorldAddress, MAX_WORLD_STACK_GRIDS, parentWorldAddress,
  parseWorldAddress, serializeWorldStack, validateWorldStack, worldStackLinkProblems,
  WORLD_GRID_COLS, WORLD_GRID_ROWS,
} from '../src/world/world-stack'

/** A v1 document: 40 × 25 character cells, as v1 pinned it. */
function legacyStack() {
  const buffer = createBuffer(40, 25)
  buffer[0][0] = { ...buffer[0][0], char: 'A' }
  buffer[24][39] = { ...buffer[24][39], char: 'Z' }
  return {
    format: 'ucode-world-stack-v1', version: 1, cols: 40, rows: 25, activeAddress: 'L200-5533',
    grids: [{
      id: 'grid-l200-5533', name: 'World overview', address: 'L200-5533',
      buffer, visible: true, locked: false,
    }],
  }
}

describe('fixed Grid world stack', () => {
  it('parses native discrete addresses without geographic coordinates', () => {
    expect(parseWorldAddress('L200-AA33')).toEqual({ level: 200, column: 370, row: 111 })
    expect(formatWorldAddress({ level: 200, column: 370, row: 111 })).toBe('L200-AA33')
    expect(parseWorldAddress('L250-AA33')).toBeNull()
  })
  it('uses an exact 2×2 parent/child scale at each 100-level step', () => {
    const children = childWorldAddresses('L200-AA33')
    expect(children).toEqual(['L300-KK66', 'L300-KL66', 'L300-KK67', 'L300-KL67'])
    expect(children.map(parentWorldAddress)).toEqual(Array(4).fill('L200-AA33'))
  })
  it('creates only fixed 80 × 75 flat grids inside a world stack', () => {
    const stack = createWorldStack()
    expect(stack.format).toBe('ucode-world-stack-v3')
    expect(stack.links).toEqual([])
    expect(WORLD_GRID_COLS).toBe(80)
    expect(WORLD_GRID_ROWS).toBe(75)
    expect(stack.grids[0].buffer).toHaveLength(WORLD_GRID_ROWS)
    expect(stack.grids[0].buffer[0]).toHaveLength(WORLD_GRID_COLS)
    expect(validateWorldStack(stack)).toBe(true)
    expect(validateWorldStack({ ...stack, cols: 41 })).toBe(false)
  })
  it('round-trips independent native world documents', () => {
    const stack = createWorldStack()
    const restored = deserializeWorldStack(JSON.parse(JSON.stringify(serializeWorldStack(stack))))
    expect(restored).toEqual(stack)
    restored.grids[0].buffer[0][0].char = 'X'
    expect(stack.grids[0].buffer[0][0].char).toBe(' ')
  })
  it('rejects unsupported, partial, and inconsistent documents', () => {
    const stack = createWorldStack()
    expect(() => deserializeWorldStack({ ...stack, version: 4 })).toThrow('Unsupported world stack version')
    expect(() => deserializeWorldStack({ ...stack, activeAddress: 'L200-0000' })).toThrow('Invalid world stack document')
    expect(() => deserializeWorldStack({ ...stack, grids: [{ ...stack.grids[0], buffer: [[]] }] })).toThrow('Invalid world stack document')
  })
  it('refuses v1 and v2 documents instead of reinterpreting or extending them', () => {
    expect(() => deserializeWorldStack(legacyStack())).toThrow(/adoptWorldStackV1/)
    expect(() => deserializeWorldStack({
      format: 'ucode-world-stack-v2', version: 2, cols: WORLD_GRID_COLS, rows: WORLD_GRID_ROWS,
      activeAddress: 'L200-5533', grids: [createWorldStack().grids[0]],
    })).toThrow(/adoptWorldStackV2/)
  })
  it('rejects oversized stack records before cloning buffers', () => {
    expect(() => deserializeWorldStack({
      format: 'ucode-world-stack-v3', version: 3, cols: WORLD_GRID_COLS, rows: WORLD_GRID_ROWS,
      activeAddress: 'L200-5533', grids: Array.from({ length: MAX_WORLD_STACK_GRIDS + 1 }, () => ({})), links: [],
    })).toThrow(`World stack exceeds ${MAX_WORLD_STACK_GRIDS} grid limit`)
  })
})

describe('v1 → v2 adoption', () => {
  it('expands every character cell into its 2 × 3 mosaic block', () => {
    const { stack, migration } = adoptWorldStackV1(legacyStack())
    expect(stack.format).toBe('ucode-world-stack-v3')
    expect(stack.links).toEqual([])
    expect(stack.cols).toBe(80)
    expect(stack.rows).toBe(75)
    expect(stack.grids[0].buffer).toHaveLength(75)
    expect(stack.grids[0].buffer[0]).toHaveLength(80)

    // A at cell (0,0) fills sub-cells (0..1, 0..2); Z at (39,24) fills (78..79, 72..74).
    for (const row of [0, 1, 2]) {
      for (const col of [0, 1]) expect(stack.grids[0].buffer[row][col].char).toBe('A')
    }
    for (const row of [72, 73, 74]) {
      for (const col of [78, 79]) expect(stack.grids[0].buffer[row][col].char).toBe('Z')
    }

    expect(migration).toEqual({
      from: 'ucode-world-stack-v1', to: 'ucode-world-stack-v3', grids: 1,
      cellsBefore: 1_000, cellsAfter: 6_000, scale: { cols: 2, rows: 3 },
    })
    expect(validateWorldStack(stack)).toBe(true)
  })

  it('produces a document the strict loader accepts', () => {
    const { stack } = adoptWorldStackV1(legacyStack())
    expect(deserializeWorldStack(JSON.parse(JSON.stringify(stack)))).toEqual(stack)
  })

  it('does not mutate the v1 input', () => {
    const legacy = legacyStack()
    adoptWorldStackV1(legacy)
    expect(legacy.grids[0].buffer).toHaveLength(25)
    expect(legacy.grids[0].buffer[0]).toHaveLength(40)
    expect(legacy.grids[0].buffer[0][1].char).toBe(' ')
  })

  it('refuses documents it cannot expand exactly', () => {
    expect(() => adoptWorldStackV1(createWorldStack())).toThrow('Unsupported world stack format')
    expect(() => adoptWorldStackV1({ ...legacyStack(), cols: 80 })).toThrow('must be 40×25 cells')
    expect(() => adoptWorldStackV1({ ...legacyStack(), version: 2 })).toThrow('Unsupported world stack version')

/** Two sibling grids, so a seam has somewhere to go. */
function twoGridStack() {
  const stack = createWorldStack()
  return { ...stack, grids: [stack.grids[0], createWorldGrid('L200-0033', 'North west')] }
}

describe('edge links in the world stack', () => {
  it('accepts a reciprocal seam between two grids', () => {
    const stack = {
      ...twoGridStack(), links: [{
        from: { layer: 'L200-5533', edge: 'east' as const },
        to: { layer: 'L200-0033', edge: 'west' as const },
        offset: 5,
      }],
    }
    expect(validateWorldStack(stack)).toBe(true)
    expect(worldStackLinkProblems(stack)).toEqual([])
    expect(deserializeWorldStack(JSON.parse(JSON.stringify(stack)))).toEqual(stack)
  })

  it('reports every unusable seam rather than the first', () => {
    const stack = {
      ...twoGridStack(), links: [
        { from: { layer: 'L200-5533', edge: 'east' as const }, to: { layer: 'L200-0033', edge: 'north' as const }, offset: 0 },
        { from: { layer: 'L200-5533', edge: 'south' as const }, to: { layer: 'L200-0033', edge: 'east' as const }, offset: 0 },
      ],
    }
    expect(validateWorldStack(stack)).toBe(false)
    expect(worldStackLinkProblems(stack)).toEqual([
      'link 1: east must meet west, not north',
      'link 2: south must meet north, not east',
    ])
  })

  it('refuses a seam to a grid the stack does not contain', () => {
    const stack = {
      ...twoGridStack(), links: [{
        from: { layer: 'L200-5533', edge: 'east' as const },
        to: { layer: 'L200-9999', edge: 'west' as const },
        offset: 0,
      }],
    }
    expect(worldStackLinkProblems(stack)).toEqual(['link 1: unknown layer L200-9999'])
  })

  it('refuses an offset that leaves no shared edge, and allows one that does', () => {
    const stack = {
      ...twoGridStack(), links: [{
        from: { layer: 'L200-5533', edge: 'north' as const },
        to: { layer: 'L200-0033', edge: 'south' as const },
        offset: 80,
      }, {
        from: { layer: 'L200-5533', edge: 'west' as const },
        to: { layer: 'L200-0033', edge: 'east' as const },
        offset: 74,
      }],
    }
    expect(worldStackLinkProblems(stack)).toEqual(['link 1: offset 80 leaves no shared edge (length 80)'])
  })

  it('refuses a link record that is not shaped like one', () => {
    const stack = { ...twoGridStack(), links: [{ from: { layer: 'L200-5533' }, to: null, offset: 'x' }] }
    expect(validateWorldStack(stack)).toBe(false)
  })

  it('round-trips links without sharing offsets or layers', () => {
    const stack = {
      ...twoGridStack(), links: [{
        from: { layer: 'L200-5533', edge: 'east' as const },
        to: { layer: 'L200-0033', edge: 'west' as const },
        offset: 5,
      }],
    }
    const copy = serializeWorldStack(stack)
    copy.links[0].offset = 9
    copy.links[0].from.layer = 'L200-9999'
    expect(stack.links[0].offset).toBe(5)
    expect(stack.links[0].from.layer).toBe('L200-5533')
  })
})

describe('v2 → v3 adoption', () => {
  it('adds an empty link set and keeps the grids', () => {
    const v3 = createWorldStack()
    const v2 = { ...v3, format: 'ucode-world-stack-v2', version: 2, links: undefined }
    const { stack, migration } = adoptWorldStackV2(v2)
    expect(stack.format).toBe('ucode-world-stack-v3')
    expect(stack.links).toEqual([])
    expect(stack.grids[0].address).toBe(v3.grids[0].address)
    expect(migration).toEqual({ from: 'ucode-world-stack-v2', to: 'ucode-world-stack-v3', grids: 1, links: 0 })
    expect(deserializeWorldStack(JSON.parse(JSON.stringify(stack)))).toEqual(stack)
  })

  it('copies buffers rather than aliasing the v2 document', () => {
    const v3 = createWorldStack()
    const v2 = { ...v3, format: 'ucode-world-stack-v2', version: 2, links: undefined }
    const { stack } = adoptWorldStackV2(v2)
    stack.grids[0].buffer[0][0].char = 'X'
    expect(v3.grids[0].buffer[0][0].char).toBe(' ')
  })

  it('refuses documents it cannot adopt exactly', () => {
    expect(() => adoptWorldStackV2(createWorldStack())).toThrow('Unsupported world stack format')
    expect(() => adoptWorldStackV2({ ...createWorldStack(), format: 'ucode-world-stack-v2', version: 1 }))
      .toThrow('Unsupported world stack version')
    expect(() => adoptWorldStackV2({ ...createWorldStack(), format: 'ucode-world-stack-v2', version: 2, cols: 40 }))
      .toThrow('must be 80×75 sub-cells')
  })
})

  })
})
