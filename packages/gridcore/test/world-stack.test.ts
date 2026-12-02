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
  it('parses an anchor and a quadrant UID, and refuses the retired pair syntax', () => {
    expect(parseWorldAddress('EARTH:L200-2013')).toEqual({ anchor: 'EARTH', level: 200, uid: '2013' })
    expect(formatWorldAddress({ anchor: 'EARTH', level: 200, uid: '2013' })).toBe('EARTH:L200-2013')
    expect(parseWorldAddress('EARTH:L200')).toEqual({ anchor: 'EARTH', level: 200, uid: '' })
    // A level that is not a scale band, and a legacy base-36 pair, are both refused.
    expect(parseWorldAddress('EARTH:L250-2013')).toBeNull()
    expect(parseWorldAddress('L200-5533')).toBeNull()
    expect(parseWorldAddress('EARTH:L200-2015')).toBeNull()
  })
  it('divides a grid into exactly four children, one quadrant digit deeper and one level finer', () => {
    const children = childWorldAddresses('EARTH:L200-2')
    expect(children).toEqual(['EARTH:L300-20', 'EARTH:L300-21', 'EARTH:L300-22', 'EARTH:L300-23'])
    expect(children.map(parentWorldAddress)).toEqual(Array(4).fill('EARTH:L200-2'))
    // Level and character move together: they are the same 2 × 2 step.
    expect(parseWorldAddress(children[0])?.level).toBe(300)
    expect(parentWorldAddress('EARTH:L200')).toBeNull()
  })
  it('creates only fixed 80 × 96 flat grids inside a world stack', () => {
    const stack = createWorldStack()
    expect(stack.format).toBe('ucode-world-stack-v4')
    expect(stack.links).toEqual([])
    expect(WORLD_GRID_COLS).toBe(80)
    expect(WORLD_GRID_ROWS).toBe(96)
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
    expect(() => deserializeWorldStack({ ...stack, version: 5 })).toThrow('Unsupported world stack version')
    expect(() => deserializeWorldStack({ ...stack, activeAddress: 'EARTH:L200-0' })).toThrow('Invalid world stack document')
    expect(() => deserializeWorldStack({ ...stack, grids: [{ ...stack.grids[0], buffer: [[]] }] })).toThrow('Invalid world stack document')
  })
  it('refuses legacy documents instead of reinterpreting or extending them', () => {
    expect(() => deserializeWorldStack(legacyStack())).toThrow(/adoptWorldStackV1/)
    expect(() => deserializeWorldStack({
      format: 'ucode-world-stack-v2', version: 2, cols: WORLD_GRID_COLS, rows: WORLD_GRID_ROWS,
      activeAddress: 'L200-5533', grids: [createWorldStack().grids[0]],
    })).toThrow(/adoptWorldStackV2/)
    expect(() => deserializeWorldStack({
      format: 'ucode-world-stack-v3', version: 3, cols: WORLD_GRID_COLS, rows: WORLD_GRID_ROWS,
      activeAddress: 'L200-5533', grids: [createWorldStack().grids[0]], links: [],
    })).toThrow(/adoptWorldStackV3/)
  })
  it('rejects oversized stack records before cloning buffers', () => {
    expect(() => deserializeWorldStack({
      format: 'ucode-world-stack-v4', version: 4, cols: WORLD_GRID_COLS, rows: WORLD_GRID_ROWS,
      activeAddress: 'EARTH:L200', grids: Array.from({ length: MAX_WORLD_STACK_GRIDS + 1 }, () => ({})), links: [],
    })).toThrow(`World stack exceeds ${MAX_WORLD_STACK_GRIDS} grid limit`)
  })
})

describe('v1 → v2 adoption', () => {
  it('expands every character cell into its 2 × 3 mosaic block', () => {
    const { stack, migration } = adoptWorldStackV1(legacyStack())
    expect(stack.format).toBe('ucode-world-stack-v4')
    expect(stack.links).toEqual([])
    expect(stack.cols).toBe(80)
    expect(stack.rows).toBe(96)
    expect(stack.grids[0].buffer).toHaveLength(96)
    expect(stack.grids[0].buffer[0]).toHaveLength(80)

    // A at cell (0,0) fills sub-cells (0..1, 0..2); Z at (39,24) fills (78..79, 72..74).
    for (const row of [0, 1, 2]) {
      for (const col of [0, 1]) expect(stack.grids[0].buffer[row][col].char).toBe('A')
    }
    for (const row of [72, 73, 74]) {
      for (const col of [78, 79]) expect(stack.grids[0].buffer[row][col].char).toBe('Z')
    }

    expect(migration).toEqual({
      from: 'ucode-world-stack-v1', to: 'ucode-world-stack-v4', grids: 1,
      cellsBefore: 1_000, cellsAfter: 7_680, scale: { cols: 2, rows: 3 },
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
    expect(stack.format).toBe('ucode-world-stack-v4')
    expect(stack.links).toEqual([])
    expect(stack.grids[0].address).toBe(v3.grids[0].address)
    expect(migration).toEqual({ from: 'ucode-world-stack-v2', to: 'ucode-world-stack-v4', grids: 1, links: 0 })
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
