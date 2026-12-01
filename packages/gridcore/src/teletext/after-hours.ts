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
  file: string
  sha256: string
  bytes: number
  fixture_sha256: string
}

/** The edition manifest written by uCodePlus/scripts/export_edition.py. */
export interface AfterHoursManifest {
  schema: 'ucode.teletext.edition/1'
  collection: string
  task: string
  runner: string
  engine: { repository: string; revision: string }
  exported_at: string
  columns: number
  rows: number
  pages: AfterHoursPageEntry[]
}

/** The index a viewer starts from. */
export const AFTER_HOURS_INDEX_PAGE = 300

/** Masthead slots, one-based, from docs/AFTER_HOURS_TELETEXT.md. */
const SLOT_TITLE = 27
const SLOT_TITLE_WIDTH = 24
const SLOT_CLOCK = 65

const FASTTEXT_COLOURS: FastTextLink['color'][] = ['red', 'green', 'yellow', 'cyan']

/** Compose the layers into 24 rows of 80 characters; a later layer wins. */
export function composeAfterHoursRows(edition: AfterHoursEdition): string[] {
  const rows: string[][] = []
  for (let y = 0; y < edition.rows; y++) {
    rows.push(Array.from({ length: edition.columns }, () => ' '))
  }
  for (const layer of edition.layers) {
    for (const placed of layer.cells) {
      const row = rows[placed.y]
      if (!row || placed.x < 0 || placed.x >= edition.columns) continue
      row[placed.x] = placed.cell.char.charAt(0) || ' '
    }
  }
  return rows.map((row) => row.join(''))
}

function titleFromRow(row: string): string {
  return row.slice(SLOT_TITLE - 1, SLOT_TITLE - 1 + SLOT_TITLE_WIDTH).trim()
}

function clockFromRow(row: string): string {
  return row.slice(SLOT_CLOCK - 1).trim()
}

/** Pages served by one exported edition set. */
export class AfterHoursProvider {
  private readonly editions = new Map<number, AfterHoursEdition>()
  private readonly rows = new Map<number, string[]>()

  constructor(editions: AfterHoursEdition[]) {
    for (const edition of editions) {
      if (this.editions.has(edition.page)) {
        throw new Error(`After Hours page ${edition.page} is declared twice`)
      }
      this.editions.set(edition.page, edition)
      this.rows.set(edition.page, composeAfterHoursRows(edition))
    }
  }

  get pageNumbers(): number[] {
    return [...this.editions.keys()].sort((a, b) => a - b)
  }

  ownsPage(page: number): boolean {
    return this.editions.has(page)
  }

  resolvePage(page: number): TeletextPage {
    const rows = this.rows.get(page)
    const edition = this.editions.get(page)
    if (!rows || !edition) throw new Error(`After Hours has no page ${page}`)
    const masthead = rows[0] ?? ''
    return {
      page,
      title: titleFromRow(masthead) || 'After Hours',
      date: clockFromRow(masthead),
      // Every row is content: this page supplies its own masthead.
      content: rows.slice(0, edition.rows),
      fasttext: this.linksFor(page),
      flags: { ownHeader: true, chrome: false },
    }
  }

  createPageLoader(): PageLoader {
    return (pageNumber: number) => this.resolvePage(pageNumber)
  }

  private linksFor(page: number): FastTextLink[] {
    if (page === AFTER_HOURS_INDEX_PAGE) {
      return this.pageNumbers
        .filter((number) => number !== AFTER_HOURS_INDEX_PAGE)
        .map((number, index) => ({
          color: FASTTEXT_COLOURS[index % FASTTEXT_COLOURS.length],
          label: `P${number}`,
          page: number,
        }))
    }
    return [{ color: 'cyan', label: 'INDEX', page: AFTER_HOURS_INDEX_PAGE }]
  }
}

/** Page numbers present in both collections. */
export function overlappingPages(mine: readonly number[], theirs: readonly number[]): number[] {
  const other = new Set(theirs)
  return mine.filter((page) => other.has(page))
}
