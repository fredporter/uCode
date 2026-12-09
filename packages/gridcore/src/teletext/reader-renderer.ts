import { createBuffer, type GridBuffer, writeBufferString } from '../buffer'
import {
  DEFAULT_TELETEXT_COLS,
  DEFAULT_TELETEXT_ROWS,
  teletextGeometry,
  type TeletextProfile,
} from './page'
import {
  BUILTIN_MOSAIC_STAMPS,
  drawMosaicLine,
  drawMosaicRectangle,
  drawTeletextBarChart,
  drawTeletextPanel,
  stampMosaic,
} from './graphics'
import {
  TELETEXT_FASTEXT,
  writeBoxedDoubleHeightTitle,
  writeSeparatedBar,
  type ReaderTeletextPage,
} from './reader-model'

export interface ReaderRenderOptions {
  /** Sanctioned page profile; derives cols/rows from the shared geometry source. */
  profile?: TeletextProfile
  cols?: number
  rows?: number
  clock?: string
  subpage?: number
}

function fillRow(buffer: GridBuffer, y: number, fg: number, bg: number): void {
  const row = buffer[y]
  if (!row) return
  for (let x = 0; x < row.length; x++) row[x] = { ...row[x], char: ' ', fg, bg }
}

export function renderReaderTeletextPage(
  pageNumber: number,
  page: ReaderTeletextPage,
  options: ReaderRenderOptions = {},
): GridBuffer {
  const geometry = options.profile ? teletextGeometry(options.profile) : undefined
  const cols = options.cols ?? geometry?.cols ?? DEFAULT_TELETEXT_COLS
  const rows = options.rows ?? geometry?.rows ?? DEFAULT_TELETEXT_ROWS
  const clock = options.clock ?? ''
  let buffer = createBuffer(cols, rows)

  fillRow(buffer, 0, 7, 4)
  buffer = writeBufferString(buffer, 1, 0, `P${pageNumber} uCode`, 7, 4, true)
  if (clock) buffer = writeBufferString(buffer, cols - clock.length - 1, 0, clock, 7, 4)

  if (page.flash) {
    fillRow(buffer, 1, 7, 1)
    buffer = writeBufferString(buffer, 1, 1, 'NEWFLASH', 7, 1, true)
    for (const cell of buffer[1]) cell.blink = true
  } else {
    writeSeparatedBar(buffer, 1, page.colour ?? 6)
  }

  writeBoxedDoubleHeightTitle(buffer, page.title, page.colour ?? 6)
  for (let index = 0; index < page.lines.length && 6 + index < rows - 2; index++) {
    buffer = writeBufferString(buffer, 1, 6 + index, page.lines[index], 7, 0)
  }

  // Editorial illustrations are authored relative to a panel anchored to the
  // right edge, so the same logical page fits both the wide and classic
  // profiles instead of being painted at page-absolute columns 43–71.
  const PANEL_WIDTH = 27
  const PANEL_HEIGHT = 14
  const PANEL_ROW = 7
  const panelX = Math.max(0, cols - PANEL_WIDTH - 4)
  const panelDotX = panelX * 2
  const panelDotY = PANEL_ROW * 3

  if (page.composition === 'data') {
    drawTeletextPanel(buffer, panelX, PANEL_ROW, PANEL_WIDTH, PANEL_HEIGHT, { foreground: page.colour ?? 3 })
    drawTeletextBarChart(buffer, panelX + 4, 18, [3, 7, 5, 9, 6, 11, 8], 8)
  } else if (page.composition === 'map') {
    drawTeletextPanel(buffer, panelX, PANEL_ROW, PANEL_WIDTH, PANEL_HEIGHT, { foreground: page.colour ?? 6 })
    const island = BUILTIN_MOSAIC_STAMPS.find((stamp) => stamp.id === 'island')
    if (island) stampMosaic(buffer, { x: panelDotX + 10, y: panelDotY + 7 }, island, { colour: 6 })
    drawMosaicLine(buffer, { x: panelDotX + 4, y: panelDotY + 29 }, { x: panelDotX + 46, y: panelDotY + 9 }, { colour: 3 })
    drawMosaicLine(buffer, { x: panelDotX + 18, y: panelDotY + 35 }, { x: panelDotX + 50, y: panelDotY + 27 }, { colour: 2 })
  } else if (page.composition === 'graphics') {
    BUILTIN_MOSAIC_STAMPS.forEach((stamp, index) => {
      stampMosaic(buffer, { x: panelDotX + 2 + index * 14, y: panelDotY + 7 }, stamp, {
        colour: [2, 3, 6, 4][index],
      })
    })
    drawMosaicRectangle(buffer, { x: panelDotX, y: panelDotY + 3 }, { x: panelDotX + 56, y: panelDotY + 34 }, { colour: 2 })
  }

  const segmentWidth = Math.floor(cols / TELETEXT_FASTEXT.length)
  TELETEXT_FASTEXT.forEach((link, index) => {
    const label = ` ${link.label} `.padEnd(segmentWidth).slice(0, segmentWidth)
    buffer = writeBufferString(buffer, index * segmentWidth, rows - 2, label, 7, link.color)
  })

  const subpages = page.subpages ?? 1
  const subLabel = subpages > 1 ? `${(options.subpage ?? 0) + 1}/${subpages}` : `P${pageNumber}`
  fillRow(buffer, rows - 1, 7, 4)
  buffer = writeBufferString(buffer, 0, rows - 1, `P${pageNumber}`, 7, 4)
  buffer = writeBufferString(buffer, 6, rows - 1, 'uCode', 7, 4)
  buffer = writeBufferString(buffer, 12, rows - 1, subLabel, 7, 4)
  if (clock) buffer = writeBufferString(buffer, cols - clock.length - 1, rows - 1, clock, 7, 4)
  return buffer
}

export function readerBufferText(buffer: GridBuffer): string {
  return buffer.map((row) => row.map((cell) => cell.char).join('').trimEnd()).join('\n')
}
