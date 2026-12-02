import { describe, expect, it } from 'vitest'
import { LAYER_GRID } from '../src/layers/layer-grid'
import {
  EDGES, OPPOSITE, edgeLength, linkFor, linkedEdges, neighbourOf, validateEdgeLink, validateEdgeLinks,
  type EdgeLink,
} from '../src/layers/edge-links'

const grid = LAYER_GRID
const layers = ['a', 'b', 'c']

const eastWest: EdgeLink = { from: { layer: 'a', edge: 'east' }, to: { layer: 'b', edge: 'west' }, offset: 5 }

describe('edge geometry', () => {
  it('spans rows on horizontal edges and columns on vertical ones', () => {
    expect(edgeLength('north', grid)).toBe(80)
    expect(edgeLength('south', grid)).toBe(80)
    expect(edgeLength('east', grid)).toBe(96)
    expect(edgeLength('west', grid)).toBe(96)
  })

  it('pairs each edge with its opposite', () => {
    expect(EDGES.map(edge => OPPOSITE[edge])).toEqual(['south', 'west', 'north', 'east'])
  })
})

describe('edge link validation', () => {
  it('accepts a reciprocal link with a whole-cell offset', () => {
    expect(validateEdgeLink(eastWest, grid, layers)).toEqual([])
  })

  it('rejects an edge meeting an edge it does not face', () => {
    const wrong: EdgeLink = { ...eastWest, to: { layer: 'b', edge: 'north' } }
    expect(validateEdgeLink(wrong, grid, layers)).toContain('east must meet west, not north')
  })

  it('rejects self-links, unknown layers and fractional offsets', () => {
    const self: EdgeLink = { from: { layer: 'a', edge: 'east' }, to: { layer: 'a', edge: 'west' }, offset: 0 }
    expect(validateEdgeLink(self, grid, layers)).toContain('a layer cannot link to itself')

    const unknown: EdgeLink = { ...eastWest, to: { layer: 'zz', edge: 'west' } }
    expect(validateEdgeLink(unknown, grid, layers)).toContain('unknown layer zz')

    const fractional: EdgeLink = { ...eastWest, offset: 1.5 }
    expect(validateEdgeLink(fractional, grid, layers)).toContain('offset must be a whole number of cells')
  })

  it('rejects an offset that leaves no shared edge', () => {
    // East/west edges span the 96 rows, so an offset of 96 shares nothing.
    expect(validateEdgeLink({ ...eastWest, offset: 96 }, grid, layers)).toEqual([
      'offset 96 leaves no shared edge (length 96)',
    ])
    expect(validateEdgeLink({ ...eastWest, offset: 95 }, grid, layers)).toEqual([])
    expect(validateEdgeLink({ ...eastWest, offset: -95 }, grid, layers)).toEqual([])
  })

  it('rejects an edge used by two links', () => {
    const second: EdgeLink = { from: { layer: 'a', edge: 'east' }, to: { layer: 'c', edge: 'west' }, offset: 0 }
    expect(validateEdgeLinks([eastWest, second], grid, layers)).toContain('a:east is linked more than once')
  })
})

describe('edge link lookup', () => {
  it('finds the neighbour and inverts the offset on the way back', () => {
    expect(neighbourOf([eastWest], 'a', 'east')).toEqual({ layer: 'b', edge: 'west', offset: 5 })
    expect(neighbourOf([eastWest], 'b', 'west')).toEqual({ layer: 'a', edge: 'east', offset: -5 })
    expect(neighbourOf([eastWest], 'a', 'north')).toBeNull()
  })

  it('reports which edges are linked', () => {
    expect(linkedEdges([eastWest], 'a')).toEqual(['east'])
    expect(linkedEdges([eastWest], 'b')).toEqual(['west'])
    expect(linkedEdges([eastWest], 'c')).toEqual([])
    expect(linkFor([eastWest], 'c', 'south')).toBeUndefined()
  })
})
