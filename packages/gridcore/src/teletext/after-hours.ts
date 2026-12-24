/**
 * After Hours teletext collection.
 *
 * Pages arrive as layer JSON exported by the uCodePlus engine
 * (`ucode.teletext.edition/1`); this module projects that data into the Reader's
 * page shape. It deliberately does not draw mosaics: GridCore's primitives already
 * ran in the engine, and a second renderer here would be a second source of truth
 * for the same art.
 *
 * An art page carries its own masthead row, so it is served with `flags.ownHeader`
 * and `flags.chrome: false`. The surface then gives all 24 rows to the page instead
 * of reserving five for a header bar, a separator, FASTEXT and the status line.
 */

import type { FastTextLink, PageLoader, TeletextPage } from './teletext-surface'

export interface AfterHoursCell {
  char: string
  fg: number
  bg: number
  mosaic?: boolean
}

export interface AfterHoursPlacedCell {
  x: number
  y: number
  cell: AfterHoursCell
}

export interface AfterHoursLayer {
  id: string
  cells: AfterHoursPlacedCell[]
}

/** One exported page, in the shape `uvcore --page N` writes. */
export interface AfterHoursEdition {
  version: number
  task: string
  runner: string
  page: number
  columns: number
  rows: number
  mosaic: { columns: number; rows: number }
  layers: AfterHoursLayer[]
}

export interface AfterHoursPageEntry {
  page: number
  /** The fixture this page was rendered from, before any renumbering. */
  authored_page?: number
  file: string
  sha256: string
  bytes: number
  fixture_sha256: string
  /** How many page numbers the export rewrote inside the artwork. */
  renumbered_text?: number
}

/** The edition manifest written by uCodePlus/scripts/export_edition.py. */
export interface AfterHoursManifest {
  schema: 'ucode.teletext.edition/1'
  collection: string
  task: string
  runner: string
  engine: { repository: string; revision: string }
  exported_at: string
  /** The number the edition's index was exported at. */
  page_base?: number
  columns: number
  rows: number
  pages: AfterHoursPageEntry[]
}

/** The index a viewer starts from. */
export const AFTER_HOURS_INDEX_PAGE = 300

/** Masthead slots, one-based, from mode9/docs/AFTER_HOURS_TELETEXT.md. */
const SLOT_SELECTOR = 1
const SLOT_SELECTOR_WIDTH = 4
const SLOT_PAGE = 22
const SLOT_PAGE_WIDTH = 5
const SLOT_TITLE = 27
const SLOT_TITLE_WIDTH = 24
const SLOT_CLOCK = 65

/**
 * Classic 40-column masthead slots, one-based, as authored in the
 * after-hours-classic, daybreak and night-mail sets: the title runs to
 * the right edge and status/clock move to row 2 (status 1, clock 29).
 */
const CLASSIC_COLUMNS = 40
const CLASSIC_SLOT_PAGE = 18
const CLASSIC_SLOT_PAGE_WIDTH = 3
const CLASSIC_SLOT_TITLE = 22
const CLASSIC_SLOT_CLOCK = 29

const FASTTEXT_COLOURS: FastTextLink['color'][] = ['red', 'green', 'yellow', 'cyan']

export interface AfterHoursMountOptions {
  /**
   * Serve the collection's first page as this number. The fixtures stay at their
   * authored 3xx numbers, because those are the uCore matrix's parity fixtures;
   * mounting renumbers the masthead and the FASTEXT links instead of the source.
   */
  firstPage?: number
}

/** Compose the layers into the edition's own geometry; a later layer wins. */
export function composeAfterHoursRows(edition: AfterHoursEdition): string[] {
  const rows: string[][] = []
  for (let y = 0; y < edition.rows; y++) {
    rows.push(Array.from({ length: edition.columns }, () => ' '))
  }
  for (const layer of edition.layers) {
    for (const placed of layer.cells) {
      const row = rows[placed.y]
      if (!row || placed.x < 0 || placed.x >= edition.columns) continue
      // First code point, not charAt(0): astral mosaic sextants are
      // surrogate pairs and charAt(0) would keep a lone surrogate.
      row[placed.x] = [...placed.cell.char][0] || ' '
    }
  }
  return rows.map((row) => row.join(''))
}

function titleFromRow(row: string, columns: number): string {
  const cells = [...row]
  if (columns === CLASSIC_COLUMNS) {
    return cells.slice(CLASSIC_SLOT_TITLE - 1).join('').trim()
  }
  return cells.slice(SLOT_TITLE - 1, SLOT_TITLE - 1 + SLOT_TITLE_WIDTH).join('').trim()
}

function clockFromRows(rows: string[], columns: number): string {
  if (columns === CLASSIC_COLUMNS) {
    return [...(rows[1] ?? '')].slice(CLASSIC_SLOT_CLOCK - 1).join('').trim()
  }
  return [...(rows[0] ?? '')].slice(SLOT_CLOCK - 1).join('').trim()
}

/** Pages served by one exported edition set. */
export class AfterHoursProvider {
  private readonly editions = new Map<number, AfterHoursEdition>()
  private readonly rows = new Map<number, string[]>()
  private readonly base: number
  private readonly offset: number

  constructor(editions: AfterHoursEdition[], options: AfterHoursMountOptions = {}) {
    // The artifacts decide their own numbering; mounting shifts from there.
    this.base = editions.length
      ? Math.min(...editions.map((edition) => edition.page))
      : AFTER_HOURS_INDEX_PAGE
    this.offset = (options.firstPage ?? this.base) - this.base
    for (const edition of editions) {
      if (this.editions.has(edition.page)) {
        throw new Error(`After Hours page ${edition.page} is declared twice`)
      }
      this.editions.set(edition.page, edition)
      this.rows.set(edition.page, composeAfterHoursRows(edition))
    }
  }

  /** The number this collection's index is served at. */
  get indexPage(): number {
    return this.base + this.offset
  }

  get pageNumbers(): number[] {
    return [...this.editions.keys()].map((page) => page + this.offset).sort((a, b) => a - b)
  }

  ownsPage(page: number): boolean {
    return this.editions.has(page - this.offset)
  }

  resolvePage(page: number): TeletextPage {
    const authored = page - this.offset
    const rows = this.rows.get(authored)
    const edition = this.editions.get(authored)
    if (!rows || !edition) throw new Error(`After Hours has no page ${page}`)
    // Row 1 is renumbered so the page agrees with the number it is served under.
    const masthead = renumberMasthead(rows[0] ?? '', page, edition.columns)
    return {
      page,
      title: titleFromRow(masthead, edition.columns) || 'After Hours',
      date: clockFromRows(rows, edition.columns),
      // The surface draws its own bar only when the page does not bring one, but
      // the field is part of the page contract and other consumers read it.
      header: masthead.trimEnd(),
      // Every row is content: this page supplies its own masthead.
      content: [masthead, ...rows.slice(1, edition.rows)],
      fasttext: this.linksFor(page),
      flags: { ownHeader: true, chrome: false },
    }
  }

  createPageLoader(): PageLoader {
    return (pageNumber: number) => this.resolvePage(pageNumber)
  }

  private linksFor(page: number): FastTextLink[] {
    if (page === this.indexPage) {
      // Classic teletext has exactly four FASTEXT keys (red/green/yellow/
      // cyan, F1-F4), so the index links at most four pages, in page
      // order, each colour once. A larger set's remaining pages stay
      // reachable from the index body listing and by page entry, as the
      // authored pages already list them.
      return this.pageNumbers
        .filter((number) => number !== this.indexPage)
        .slice(0, FASTTEXT_COLOURS.length)
        .map((number, index) => ({
          color: FASTTEXT_COLOURS[index],
          label: `P${number}`,
          page: number,
        }))
    }
    return [{ color: 'cyan', label: 'INDEX', page: this.indexPage }]
  }
}

/** Overwrite one masthead field, padding the field so nothing is left behind. */
function writeField(row: string[], start: number, width: number, value: string): void {
  const text = value.padEnd(width).slice(0, width)
  for (let index = 0; index < width; index++) {
    row[start - 1 + index] = text[index] ?? ' '
  }
}

/** Rewrite the selector and page fields to the number this page is mounted at. */
function renumberMasthead(masthead: string, mounted: number, columns: number): string {
  const row = [...masthead]
  while (row.length < columns) row.push(' ')
  writeField(row, SLOT_SELECTOR, SLOT_SELECTOR_WIDTH, `P${mounted}`)
  if (columns === CLASSIC_COLUMNS) {
    writeField(row, CLASSIC_SLOT_PAGE, CLASSIC_SLOT_PAGE_WIDTH, String(mounted))
  } else {
    writeField(row, SLOT_PAGE, SLOT_PAGE_WIDTH, String(mounted))
  }
  return row.join('')
}

/** How many page numbers the artwork of a fixture names. */

const MANIFEST_FILE = 'manifest.json'

/**
 * Fetch an exported edition directory and build its provider.
 *
 * The host supplies the base URL (for example `/library/teletext/after-hours`), so
 * the packages make no assumption about where artifacts live. Integrity is not
 * re-checked here — `export_edition.py --check` re-renders the pages and is the
 * gate that proves the copy still matches the engine.
 */
export async function loadAfterHoursEdition(
  baseUrl: string,
  options: AfterHoursMountOptions & { fetch?: typeof fetch } = {},
): Promise<{ manifest: AfterHoursManifest; provider: AfterHoursProvider }> {
  const request = options.fetch ?? fetch
  const root = baseUrl.replace(/\/+$/, '')

  const manifestResponse = await request(`${root}/${MANIFEST_FILE}`)
  if (!manifestResponse.ok) {
    throw new Error(`After Hours manifest unavailable at ${root}: ${manifestResponse.status}`)
  }
  const manifest = (await manifestResponse.json()) as AfterHoursManifest
  if (manifest.schema !== 'ucode.teletext.edition/1') {
    throw new Error(`unexpected After Hours edition schema: ${String(manifest.schema)}`)
  }

  const editions = await Promise.all(
    manifest.pages.map(async (entry) => {
      const response = await request(`${root}/${entry.file}`)
      if (!response.ok) throw new Error(`${entry.file} unavailable: ${response.status}`)
      return (await response.json()) as AfterHoursEdition
    }),
  )

  return {
    manifest,
    provider: new AfterHoursProvider(editions, { firstPage: options.firstPage }),
  }
}

/** Page numbers present in both collections. */
export function overlappingPages(mine: readonly number[], theirs: readonly number[]): number[] {
  const other = new Set(theirs)
  return mine.filter((page) => other.has(page))
}

/**
 * Serve `collection` where it owns the page and fall back otherwise.
 *
 * Mounting is how After Hours reaches the Reader without renumbering the
 * fixtures: the collection answers P700–P705 and the existing catalogue keeps
 * everything else.
 */
export function composePageLoaders(
  collection: { ownsPage(page: number): boolean; resolvePage(page: number): TeletextPage },
  fallback: PageLoader,
): PageLoader {
  return (pageNumber: number) =>
    collection.ownsPage(pageNumber) ? collection.resolvePage(pageNumber) : fallback(pageNumber)
}
