/**
 * Edge links — how two layers sit beside each other.
 *
 * A layer is 80 × 75 sub-cells. Two layers can be *contiguous* across an edge: their
 * shared edge is the same length, and an offset says which cell on one edge meets the
 * first cell on the other. This is adjacency, not hierarchy: the world stack's 2 × 2
 * nesting stays as it is, and links describe the map a player can walk across.
 *
 *   A.east  ↔  B.west   offset +5   →  A's row 5 meets B's row 0
 *
 * The rules exist because a link that is not reciprocal, or that reuses an edge twice,
 * produces a map that looks right and walks wrong.
 */

export type Edge = "north" | "east" | "south" | "west"

/** The four edges, in a stable order. */
export const EDGES: readonly Edge[] = ["north", "east", "south", "west"] as const

export const OPPOSITE: Readonly<Record<Edge, Edge>> = {
  north: "south",
  south: "north",
  east: "west",
  west: "east",
}

export interface EdgeEnd {
  layer: string
  edge: Edge
}

export interface EdgeLink {
  from: EdgeEnd
  to: EdgeEnd
  /** Cells along the shared edge; positive moves the neighbour down/right. */
  offset: number
}

export interface LayerGrid {
  cols: number
  rows: number
}

/** How many cells an edge spans: horizontal edges run along columns. */
export function edgeLength(edge: Edge, grid: LayerGrid): number {
  return edge === "north" || edge === "south" ? grid.cols : grid.rows
}

/** Errors in one link, as strings so a caller can report them all at once. */
export function validateEdgeLink(
  link: EdgeLink,
  grid: LayerGrid,
  layers: readonly string[],
): string[] {
  const problems: string[] = []
  if (!layers.includes(link.from.layer)) problems.push(`unknown layer ${link.from.layer}`)
  if (!layers.includes(link.to.layer)) problems.push(`unknown layer ${link.to.layer}`)
  if (link.from.layer === link.to.layer) problems.push("a layer cannot link to itself")
  if (OPPOSITE[link.from.edge] !== link.to.edge) {
    problems.push(`${link.from.edge} must meet ${OPPOSITE[link.from.edge]}, not ${link.to.edge}`)
  }
  if (!Number.isInteger(link.offset)) problems.push("offset must be a whole number of cells")
  const span = Math.min(edgeLength(link.from.edge, grid), edgeLength(link.to.edge, grid))
  if (Math.abs(link.offset) >= span) {
    problems.push(`offset ${link.offset} leaves no shared edge (length ${span})`)
  }
  return problems
}

/**
 * Errors across a whole link set: every link valid, no edge used twice, and each
 * neighbour relationship stated once.
 */
export function validateEdgeLinks(
  links: readonly EdgeLink[],
  grid: LayerGrid,
  layers: readonly string[],
): string[] {
  const problems: string[] = []
  const used = new Map<string, number>()

  for (const [index, link] of links.entries()) {
    for (const problem of validateEdgeLink(link, grid, layers)) {
      problems.push(`link ${index + 1}: ${problem}`)
    }
    for (const end of [link.from, link.to]) {
      const key = `${end.layer}:${end.edge}`
      const count = (used.get(key) ?? 0) + 1
      used.set(key, count)
      if (count > 1) problems.push(`${key} is linked more than once`)
    }
  }
  return problems
}

/** The link attached to one layer's edge, if any. */
export function linkFor(
  links: readonly EdgeLink[],
  layer: string,
  edge: Edge,
): EdgeLink | undefined {
  return links.find(
    (link) =>
      (link.from.layer === layer && link.from.edge === edge) ||
      (link.to.layer === layer && link.to.edge === edge),
  )
}

/** The layer on the other side of one edge. */
export function neighbourOf(
  links: readonly EdgeLink[],
  layer: string,
  edge: Edge,
): { layer: string; edge: Edge; offset: number } | null {
  const link = linkFor(links, layer, edge)
  if (!link) return null
  const fromHere = link.from.layer === layer && link.from.edge === edge
  const other = fromHere ? link.to : link.from
  // The offset is stated from `from`; walking the link the other way inverts it.
  return { layer: other.layer, edge: other.edge, offset: fromHere ? link.offset : -link.offset }
}

/** Every edge of a layer that is linked, for a UI to mark. */
export function linkedEdges(links: readonly EdgeLink[], layer: string): Edge[] {
  return EDGES.filter((edge) => linkFor(links, layer, edge) !== undefined)
}
