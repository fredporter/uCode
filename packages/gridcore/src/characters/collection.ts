/**
 * The glyph collection — one list, four families.
 *
 * Everything here is a *rule*, not a layout: `buildCharacterCatalogue` produces 94 ASCII
 * glyphs, 96 Latin-1 glyphs, retro symbols, icons, emoji, 128 mosaic ornaments, sprites
 * and BOBs, and the editor must show exactly four families:
 *
 *   teletext  — 2 × 3 mosaic ornaments (kind `teletext-mosaic`)
 *   terminal  — ASCII glyphs (Press Start 2P / "player2" register)
 *   sprite    — built-in mosaic stamps
 *   emoji     — emoji atlas entries
 *
 * Out of scope by decision: `symbol`, `icon`, `bob` (a BOB is a layer, not a cell), the
 * Latin-1 / international glyphs, blanks and control codes.
 */
import type { CharacterCatalogueEntry } from "./catalogue"
import { subCellFootprintFromPx } from "../layers/layer-grid"

export type GlyphFamily = "teletext" | "terminal" | "sprite" | "emoji"

/** The families, in display order. */
export const GLYPH_FAMILIES: readonly GlyphFamily[] = ["teletext", "terminal", "sprite", "emoji"] as const

/** Kinds that never appear in the collection. */
const EXCLUDED_KINDS = new Set(["symbol", "icon", "bob"])

/** Tags that mark a glyph as international rather than part of the base set. */
const EXCLUDED_TAGS = new Set(["latin-1"])

/** Starter caps: the base text set is complete, the ornament sets are curated. */
export const STARTER_LIMITS: Readonly<Record<GlyphFamily, number>> = {
  teletext: 24,
  terminal: 94,
  sprite: 12,
  emoji: 12,
}

/** Which family an entry belongs to, or null when it is excluded. */
export function familyOf(entry: CharacterCatalogueEntry): GlyphFamily | null {
  if (EXCLUDED_KINDS.has(entry.kind)) return null
  if (entry.tags?.some((tag) => EXCLUDED_TAGS.has(tag))) return null

  if (entry.kind === "teletext-mosaic") return "teletext"
  if (entry.kind === "sprite") return "sprite"
  if (entry.kind === "emoji") return "emoji"
  if (entry.kind !== "glyph") return null

  // Blanks and control codes are not glyphs you place.
  const preview = entry.preview ?? ""
  const code = preview.codePointAt(0) ?? 0
  if (!preview.trim() || code < 0x21) return null

  // ASCII belongs to the terminal register; anything else has been excluded above.
  return code <= 0x7e ? "terminal" : null
}

export interface GlyphCollectionOptions {
  /** Restrict to these families (default: all four, in display order). */
  families?: readonly GlyphFamily[]
  /** Caps per family (default `STARTER_LIMITS`). */
  limits?: Partial<Record<GlyphFamily, number>>
  /** Free-text filter over the label and the preview character. */
  text?: string
}

/**
 * The collection: one ordered list across the four families.
 *
 * Ordering is deliberate — family order first, then the catalogue's own order — so the
 * list is stable between renders and a glyph keeps its position when the search changes.
 */
export function glyphCollection(
  entries: readonly CharacterCatalogueEntry[],
  options: GlyphCollectionOptions = {},
): CharacterCatalogueEntry[] {
  const families = options.families ?? GLYPH_FAMILIES
  const text = (options.text ?? "").trim().toLocaleLowerCase()
  const kept: Record<string, number> = {}

  const result: CharacterCatalogueEntry[] = []
  for (const family of GLYPH_FAMILIES) {
    if (!families.includes(family)) continue
    const limit = options.limits?.[family] ?? STARTER_LIMITS[family]
    for (const entry of entries) {
      if (familyOf(entry) !== family) continue
      if (text && !matches(entry, text)) continue
      const count = kept[family] ?? 0
      if (count >= limit) break
      kept[family] = count + 1
      result.push(entry)
    }
  }
  return result
}

function matches(entry: CharacterCatalogueEntry, text: string): boolean {
  return (
    entry.label.toLocaleLowerCase().includes(text) ||
    (entry.preview ?? "").toLocaleLowerCase().includes(text)
  )
}

/** How many entries each family contributes, honouring the same rules. */
export function collectionCounts(
  entries: readonly CharacterCatalogueEntry[],
  options: GlyphCollectionOptions = {},
): Record<GlyphFamily, number> {
  const counts = { teletext: 0, terminal: 0, sprite: 0, emoji: 0 } as Record<GlyphFamily, number>
  for (const entry of glyphCollection(entries, options)) counts[familyOf(entry)!] += 1
  return counts
}

/**
 * Size badge for a chip: how many mosaic sub-cells the glyph occupies.
 *
 * This is the same footprint the stamp uses, so the badge cannot disagree with what a
 * click actually writes.
 */
export function collectionBadge(entry: CharacterCatalogueEntry): string {
  if (entry.kind === "teletext-mosaic") return "2×3"
  const bitmap = entry.bitmap
  if (bitmap) {
    const footprint = subCellFootprintFromPx({ width: bitmap.width, height: bitmap.height })
    return `${footprint.w}×${footprint.h}`
  }
  const metrics = entry.metrics
  if (metrics?.width && metrics?.height) {
    const footprint = subCellFootprintFromPx({ width: metrics.width, height: metrics.height })
    return `${footprint.w}×${footprint.h}`
  }
  return "1×1"
}
