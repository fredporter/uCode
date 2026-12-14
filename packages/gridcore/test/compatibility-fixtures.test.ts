/**
 * Macro D compatibility fixtures (CP2).
 *
 * Deterministic, in-repo fixtures for the compatibility surface Macro D
 * certifies — no network, no host fonts, no proprietary media, and no real
 * BBC BASIC engine (that acceptance stays with the Python runtime suites /
 * Depot packaging; this file certifies the GridCore-side contracts):
 *
 * - BBC BASIC / MODE 7: VDU 17/31 sequences are consumed with their correct
 *   arity and never leak parameter bytes as glyphs; MODE 7 control codes
 *   (alpha/graphics colours, flash/steady, double-height, new background,
 *   hold/release) interpret a representative Ceefax-style line the way the
 *   authentic hardware does; the classic 40x25 profile stays distinct from
 *   the modern 74x25 reading register.
 * - Representative imported retro assets: a sextant grid seed renders
 *   deterministically through `renderSeed`, a v1 layer map adopts losslessly
 *   to the pinned 80x96 grid, ASCII-art sprites register through
 *   `BobBlitter`, and sprite banks refuse cross-bank re-tagging.
 */
import { describe, expect, it } from 'vitest'
import {
  BobBlitter,
  createBobFromAscii,
  createSpriteBank,
  interpretTeletextLine,
  ALPHA_GREEN,
  ALPHA_RED,
  CONTIGUOUS_GRAPHICS,
  DOUBLE_HEIGHT,
  FLASH,
  GRAPHICS_CYAN,
  HOLD_GRAPHICS,
  NEW_BACKGROUND,
  NORMAL_HEIGHT,
  RELEASE_GRAPHICS,
  SEPARATED_GRAPHICS,
  STEADY,
  teletextGeometry,
  DEFAULT_TELETEXT_PROFILE,
  consumeVdu,
  createVduState,
  VDU_PARAM_COUNTS,
  patternToChar,
  charToPattern,
  renderSeed,
  isGridSeed,
  adoptLayerMapV1,
  adoptLayerMapV2,
  isLayerMap,
  type GridSeed,
  type LayerMap,
} from '../src/index'

const c = (code: number): string => String.fromCharCode(code)

describe('BBC BASIC / MODE 7 compatibility fixtures (Macro D)', () => {
  it('interprets a representative MODE 7 line: colours, flash, double-height, backgrounds', () => {
    const line =
      `${c(ALPHA_RED)}${c(DOUBLE_HEIGHT)}${c(FLASH)}NEWS` +
      `${c(STEADY)}${c(NORMAL_HEIGHT)}` +
      `${c(ALPHA_GREEN)}${c(NEW_BACKGROUND)}ok`
    const cells = interpretTeletextLine(line)
    expect(cells).toHaveLength(6)
    expect(cells[0]).toMatchObject({ char: 'N', fg: 1, blink: true, dh: 'top' })
    expect(cells[3]).toMatchObject({ char: 'S', fg: 1, blink: true })
    expect(cells[4]).toMatchObject({ char: 'o', fg: 2, bg: 2, blink: false })
    expect(cells[4].dh).toBeUndefined()
    expect(cells[5]).toMatchObject({ char: 'k', fg: 2, bg: 2 })
  })

  it('decodes separated and contiguous graphics identically, hold repeats the last mosaic', () => {
    const separated = interpretTeletextLine(
      `${c(SEPARATED_GRAPHICS)}${c(GRAPHICS_CYAN)}${c(0x40 | 63)}${c(HOLD_GRAPHICS)}AB${c(RELEASE_GRAPHICS)}C`,
    )
    expect(separated[0].char).toBe(patternToChar(63))
    expect(separated[0].fg).toBe(6)
    expect(separated[1].char).toBe(separated[0].char)
    expect(separated[2].char).toBe(separated[0].char)
    expect(separated[3].char).toBe('C')
    expect(separated[3].mosaic).toBeUndefined()

    const contiguous = interpretTeletextLine(
      `${c(CONTIGUOUS_GRAPHICS)}${c(0x40 | 21)}${c(HOLD_GRAPHICS)}Z`,
    )
    expect(contiguous[0].char).toBe(patternToChar(21))
    expect(contiguous[1].char).toBe(contiguous[0].char)
  })

  it('keeps the classic MODE 7 geometry distinct from the modern reading register', () => {
    expect(teletextGeometry('classic')).toEqual({ profile: 'classic', cols: 40, rows: 25 })
    expect(teletextGeometry('reading')).toEqual({ profile: 'reading', cols: 74, rows: 25 })
    expect(DEFAULT_TELETEXT_PROFILE).toBe('reading')
  })

  it('consumes VDU 17/31 with correct arity and never leaks parameter bytes as glyphs', () => {
    const state = createVduState()
    // VDU 17,135 -> foreground colour 7 (135-128) in MODE 7 ordering.
    expect(consumeVdu(`${c(17)}${c(135)}`, state)).toEqual({ consumed: 2 })
    expect(state.fg).toBe(7)
    // VDU 31,5,2 -> TAB(5,2).
    expect(consumeVdu(`${c(31)}${c(5)}${c(2)}`, state)).toEqual({ consumed: 3 })
    expect(state.tab).toEqual({ x: 5, y: 2 })
    // Incomplete sequences wait for more stream bytes instead of guessing.
    expect(consumeVdu(`${c(31)}${c(5)}`, state)).toBeNull()
    expect(VDU_PARAM_COUNTS[17]).toBe(1)
    expect(VDU_PARAM_COUNTS[31]).toBe(2)
    expect(VDU_PARAM_COUNTS[22]).toBe(1)
  })

  it('round-trips every sextant pattern through the MODE 7 mosaic table (61/62 snap is documented)', () => {
    for (let pattern = 0; pattern < 64; pattern++) {
      const roundTripped = charToPattern(patternToChar(pattern))
      // 61/62 have no Unicode sextant codepoint and snap to the full block.
      expect(roundTripped, `pattern ${pattern}`).toBe(pattern === 61 || pattern === 62 ? 63 : pattern)
    }
  })
})

describe('representative imported retro assets (Macro D)', () => {
  it('renders a sextant grid seed deterministically and rejects malformed seeds', () => {
    const seed: GridSeed = {
      format: 'ucode-grid-seed-v1',
      name: 'Fixture Frame',
      cols: 4,
      rows: 2,
      fg: 6,
      bg: 0,
      cells: [63, 21, 0, 42, 1, 0, 0, 63],
    }
    expect(isGridSeed(seed)).toBe(true)
    expect(isGridSeed(null)).toBe(false)
    expect(isGridSeed({ ...seed, format: 'nope' })).toBe(false)
    expect(isGridSeed({ ...seed, cells: [1, 2] })).toBe(false)

    const buffer = renderSeed(seed)
    expect(buffer).toHaveLength(2)
    expect(buffer[0]).toHaveLength(4)
    expect(buffer[0][0].char).toBe(patternToChar(63))
    expect(buffer[0][1].char).toBe(patternToChar(21))
    expect(buffer[0][2]).toMatchObject({ char: ' ' })
    expect(buffer[0][0].fg).toBe(6)
    // Deterministic: rendering twice is identical.
    expect(renderSeed(seed)).toEqual(buffer)
  })

  it('adopts a v1 40x25 layer map to the pinned grid without losing cells, then v2 to v3 cleanly', () => {
    const v1: LayerMap = {
      format: 'ucode-layer-map-v1',
      name: 'Fixture Coast',
      projection: 'equirectangular',
      bounds: { latMin: -60, latMax: 85, lonMin: -180, lonMax: 180 },
      cols: 40,
      rows: 25,
      layers: [{
        id: 'terrain',
        name: 'Terrain',
        colour: 2,
        cells: [
          { col: 0, row: 0, pattern: 1 },
          { col: 39, row: 24, pattern: 63, fg: 5 },
        ],
      }],
    }
    const { map: v3, migration } = adoptLayerMapV1(v1)
    expect(migration.cellsBefore).toBe(2)
    expect(migration.cellsAfter).toBe(7)
    expect(isLayerMap(v3)).toBe(true)
    expect(v3.cols).toBe(80)
    expect(v3.rows).toBe(96)
    expect(v3.layers[0].cells.filter(cell => cell.fg === 5)).toHaveLength(6)

    // v2 -> v3 is a pure relabel: nothing resampled, surveyed count reported.
    const v2: LayerMap = { ...v3, format: 'ucode-layer-map-v2' }
    const adopted = adoptLayerMapV2(v2)
    expect(adopted.map.format).toBe('ucode-layer-map-v3')
    expect(adopted.migration.cells).toBe(7)
    expect(adopted.migration.surveyed).toBe(0)
  })

  it('registers ASCII-art sprites and refuses cross-bank re-tagging', () => {
    const hero = createBobFromAscii('hero', [[
      '.##.',
      '#..#',
      '####',
    ]], { '#': 7, '.': 0 })
    const blitter = new BobBlitter()
    blitter.defineBob(hero)
    const bank = createSpriteBank('retro-fixtures', [hero])
    expect(bank.version).toBe(1)
    expect(() => blitter.defineBank(bank)).not.toThrow()
    const stray = { ...createBobFromAscii('stray', [['#']], { '#': 1 }), bankId: 'other-bank' }
    expect(() => createSpriteBank('retro-fixtures', [stray])).toThrow(/refusing to re-tag/)
  })
})