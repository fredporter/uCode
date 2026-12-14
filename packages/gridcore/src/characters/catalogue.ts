import { patternToChar } from '../seeds'
import { BEDSTEAD_PIXELS } from '../seeds/bedstead-pixels'
import { TERMINAL_PIXELS } from '../seeds/terminal-pixels'
import { EMOJI_ATLAS } from '../seeds/emoji-atlas'
import { ICON_ATLAS } from '../seeds/icon-atlas'
import { CURATED_BOBS, CURATED_SPRITES, curatedBobFrames, curatedSpriteBitmap } from '../seeds/curated-packs'
import { toGrapheme } from './grapheme'
import type { CharacterAssetKind, GlyphRef, MosaicPattern } from './types'
import type { WorkCounter } from '../interaction/performance'
import { workCounterFor } from '../interaction/performance'

export type CharacterCatalogueCategory = CharacterAssetKind | 'all'
export type CharacterRegister = 'square' | 'reading'

export interface CharacterCatalogueEntry extends GlyphRef {
  version: 1
  label: string
  preview: string
  registers: CharacterRegister[]
  rendering: 'font-atlas' | 'procedural' | 'deterministic-bitmap' | 'platform-fallback'
  provenance: string
  license: string
  bitmapId?: string
  /** Additive v1 field: reviewed deterministic artwork (badge 'curated'), not a platform reference. */
  curated?: boolean
  /** Additive v1 field: Teletext mosaic pattern (0-63) + separated flag; preserved through handoff. */
  mosaic?: MosaicPattern
  /** Additive v1 field: per-frame durations for BOB entries (ms), parallel to `frames`. */
  frameDurationMs?: number[]
  bitmap?: {
    width: number
    height: number
    pixels: boolean[]
  }
  frames?: Array<{
    width: number
    height: number
    pixels: boolean[]
  }>
}

const EMOJI = [
  '😀','😃','😄','😁','😆','😅','😂','🤣','😊','😇','🙂','🙃','😉','😍','🥰','😘',
  '😎','🤓','🧐','🤖','👻','💀','👾','🐱','🐶','🦊','🐸','🐝','🦋','🌱','🌲','🌵',
  '🍎','🍋','🍄','🍕','🎮','🕹️','🎲','♟️','⚽','🏆','🚗','🚀','🛸','⌚','💡','🔑',
  '🔒','🔓','🔔','🎵','❤️','🧡','💛','💚','💙','💜','⭐','✨','🔥','⚡','☀️','🌙',
  '☁️','🌧️','❄️','🟥','🟦','🟧','🟨','🟩','🟪','⬛','⬜','✔','✖','✅','❌','⚠️','ℹ️','⬅️','⬆️','➡️','⬇️','↩️','▶️','⏸️','⏹️',
  '👍','👍🏽','👎','👏','🙌','👋','✋','👌','🤝','👩‍💻','🧑‍🚀','👨‍👩‍👧','🏳️‍🌈','🏴‍☠️',
] as const

// Deliberately constrained to shapes that are useful in grid software. Broad
// Unicode symbol sweeps produce unsupported-font tofu and an unusable picker.
const RETRO_SYMBOL_RANGES = [
  [0x2500, 0x257f, 'box drawing'],
  [0x2580, 0x259f, 'block'],
] as const

const RETRO_SYMBOLS = [
  '←','↑','→','↓','↔','↕','↖','↗','↘','↙','↩','↪','↻',
  '±','×','÷','≈','≠','≤','≥','∞','√','°','•','·','…','©','®','™',
  '■','□','▪','▫','▲','△','▼','▽','◆','◇','○','●','◐','◑','◒','◓',
  '♠','♥','♦','♣','♪','♫','☀','☁','☂','☃','☎','☑','☒','☠','⚑','⚐',
] as const

const ICONS = [
  ['⌂', 'Home'], ['⌕', 'Search'], ['⚙', 'Settings'], ['✎', 'Edit'],
  ['✓', 'Confirm'], ['✕', 'Close'], ['＋', 'Add'], ['−', 'Remove'],
  ['←', 'Back'], ['→', 'Forward'], ['↑', 'Up'], ['↓', 'Down'],
  ['▶', 'Play'], ['Ⅱ', 'Pause'], ['■', 'Stop'], ['↻', 'Refresh'],
  ['☰', 'Menu'], ['ⓘ', 'Information'], ['⚠', 'Warning'], ['★', 'Favourite'],
] as const

const CHARACTER_KINDS = new Set<CharacterAssetKind>([
  'glyph', 'icon', 'symbol', 'emoji', 'teletext-mosaic', 'sprite', 'bob',
])
const CHARACTER_REGISTERS = new Set<CharacterRegister>(['square', 'reading'])
const CHARACTER_RENDERINGS = new Set<CharacterCatalogueEntry['rendering']>([
  'font-atlas', 'procedural', 'deterministic-bitmap', 'platform-fallback',
])

type PixelAsset = NonNullable<CharacterCatalogueEntry['bitmap']>

function isPixelAsset(value: unknown): value is PixelAsset {
  if (!value || typeof value !== 'object') return false
  const asset = value as Partial<PixelAsset>
  return Number.isInteger(asset.width) && asset.width! > 0 &&
    Number.isInteger(asset.height) && asset.height! > 0 &&
    Array.isArray(asset.pixels) && asset.pixels.length === asset.width! * asset.height! &&
    asset.pixels.every(pixel => typeof pixel === 'boolean')
}

function clonePixelAsset(asset: PixelAsset): PixelAsset {
  return { width: asset.width, height: asset.height, pixels: [...asset.pixels] }
}

function entry(
  preview: string,
  kind: CharacterAssetKind,
  label: string,
  tags: string[],
  family?: string,
  rendering: CharacterCatalogueEntry['rendering'] = 'platform-fallback',
  provenance = 'Unicode Standard',
  license = 'Unicode Data Files and Software License',
): CharacterCatalogueEntry {
  const grapheme = toGrapheme(preview)
  const codepoints = Array.from(preview).filter((char) => char.codePointAt(0) !== 0xfe0f)
  const bitmapId = codepoints.length === 1
    ? `U+${codepoints[0].codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`
    : undefined
  // Deterministic truth: classification follows *resolvable pixels*, not the
  // caller's guess. Emoji atlas (12x12 colour) wins, then Bedstead (12x20
  // mono), then Terminal/Press Start (8x8 mono). `procedural` callers
  // (mosaic/sprite/BOB stamps) keep their procedural classification.
  const inEmoji = Boolean(bitmapId && bitmapId in EMOJI_ATLAS.glyphs)
  const inIcon = Boolean(bitmapId && bitmapId in ICON_ATLAS.glyphs)
  const inBedstead = Boolean(bitmapId && bitmapId in BEDSTEAD_PIXELS.glyphs)
  const inTerminal = Boolean(bitmapId && bitmapId in TERMINAL_PIXELS.glyphs)
  const hasDeterministicBitmap = inEmoji || inIcon || inBedstead || inTerminal
  const deterministic = hasDeterministicBitmap && rendering !== 'procedural'
  return {
    id: `${kind}:${grapheme.id}`, kind, version: 1, label, preview, grapheme, family,
    metrics: { width: 1, height: 1, advance: 1 }, tags,
    registers: ['square', 'reading'],
    rendering: deterministic ? 'deterministic-bitmap' : rendering,
    provenance: inEmoji
      ? 'uCode Pixel Emoji atlas'
      : inIcon
        ? 'uCode Curated Icons atlas'
      : inBedstead
        ? 'Bedstead font atlas (seeds/gridcore/glyph-atlas.bedstead.json)'
        : provenance,
    license: inEmoji || inIcon
      ? 'uCode project license'
      : inBedstead && license === 'Unicode Data Files and Software License'
        ? 'Bedstead font license'
        : license,
    ...(inEmoji || inIcon ? { curated: true } : {}),
    bitmapId: deterministic ? bitmapId : undefined,
  }
}

export function buildCharacterCatalogue(): CharacterCatalogueEntry[] {
  const entries: CharacterCatalogueEntry[] = []
  for (let code = 0x20; code <= 0x7e; code++) {
    const preview = String.fromCodePoint(code)
    entries.push(entry(preview, 'glyph', `ASCII ${preview}`, ['ascii', 'latin'], 'terminal', 'font-atlas', 'uCode core font atlases', 'Project font licenses'))
  }
  for (let code = 0xa0; code <= 0xff; code++) {
    const preview = String.fromCodePoint(code)
    const bitmapId = `U+${code.toString(16).toUpperCase().padStart(4, '0')}`
    // entry() reclassifies to deterministic-bitmap when the Bedstead pixels
    // resolve (all 96 do); otherwise it stays font-atlas. No key-presence lie.
    entries.push(entry(preview, 'glyph', `Latin-1 ${bitmapId}`, ['latin-1'], 'bedstead', 'font-atlas', 'Bedstead font atlas', 'Bedstead font license'))
  }
  for (const [start, end, tag] of RETRO_SYMBOL_RANGES) for (let code = start; code <= end; code++) {
    entries.push(entry(String.fromCodePoint(code), 'symbol', `${tag} U+${code.toString(16).toUpperCase()}`, [tag, 'unicode']))
  }
  for (const preview of RETRO_SYMBOLS) entries.push(entry(preview, 'symbol', `Retro symbol ${preview}`, ['retro', 'game', 'software']))
  for (const [preview, label] of ICONS) entries.push(entry(preview, 'icon', label, ['icon', 'ui', label.toLocaleLowerCase()]))
  for (const emoji of EMOJI) {
    const item = entry(emoji, 'emoji', `Emoji ${toGrapheme(emoji).id}`, ['emoji', 'colour'])
    // Broad emoji beyond the baked core pack are compatibility references,
    // not finished artwork: label them honestly so no consumer mistakes a
    // host-font fallback for reviewed deterministic rendering.
    if (item.rendering === 'platform-fallback') {
      item.provenance = 'Unicode Standard (platform fallback; no baked artwork)'
      item.tags = [...item.tags, 'platform-fallback', 'uncurated']
    }
    entries.push(item)
  }
  for (const separated of [false, true]) for (let bits = 0; bits < 64; bits++) {
    const mode = separated ? 'separated' : 'contiguous'
    entries.push({
      ...entry(patternToChar(bits), 'teletext-mosaic', `Mosaic ${bits} ${mode}`, ['teletext', 'mosaic', mode], 'bedstead', 'procedural', 'GridCore 2x3 mosaic generator', 'uCode project license'),
      id: `teletext-mosaic:${mode}:${bits}`, registers: ['reading'],
      mosaic: { bits, separated }, curated: true,
    })
  }
  for (const pack of CURATED_SPRITES) entries.push({
    ...entry(pack.preview, 'sprite', pack.label, ['sprite', 'stamp', pack.category], undefined, 'deterministic-bitmap', 'uCode curated sprite pack (seeds/curated-packs)', 'uCode project license'),
    id: `sprite:${pack.id}`, curated: true,
    bitmap: curatedSpriteBitmap(pack),
  })
  for (const pack of CURATED_BOBS) {
    const { bitmap, frames } = curatedBobFrames(pack)
    entries.push({
      ...entry(pack.preview, 'bob', `${pack.label} BOB`, ['bob', 'sprite', 'animated', pack.category], undefined, 'deterministic-bitmap', 'uCode curated BOB pack (seeds/curated-packs)', 'uCode project license'),
      id: `bob:${pack.id}`, curated: true, bitmap, frames,
      frameDurationMs: [...pack.frameDurationMs],
    })
  }
  return entries
}

export interface CharacterCatalogueQuery {
  text?: string
  category?: CharacterCatalogueCategory
  register?: CharacterRegister
  limit?: number
}

export function searchCharacterCatalogue(
  catalogue: readonly CharacterCatalogueEntry[],
  query: CharacterCatalogueQuery = {},
  counter?: WorkCounter,
): CharacterCatalogueEntry[] {
  const budget = counter ?? workCounterFor('catalogueSearch')
  const needle = query.text?.trim().toLocaleLowerCase() ?? ''
  return catalogue.filter((item) => {
    budget.charge(1)
    if (query.category && query.category !== 'all' && item.kind !== query.category) return false
    if (query.register && !item.registers.includes(query.register)) return false
    if (!needle) return true
    return [item.preview, item.label, item.id, item.grapheme?.id, item.bitmapId ?? '', ...(item.tags ?? [])].join(' ').toLocaleLowerCase().includes(needle)
  }).slice(0, query.limit ?? catalogue.length)
}

export const CHARACTER_CATALOGUE = buildCharacterCatalogue()

/** Decode hex-row mono glyphs (MSB = leftmost pixel) to boolean pixels. */
export function hexRowsToPixels(rows: readonly string[], width: number): boolean[] {
  const pixels: boolean[] = []
  for (const row of rows) {
    const value = Number.parseInt(row, 16)
    for (let x = 0; x < width; x++) {
      pixels.push(((value >>> (width - 1 - x)) & 1) === 1)
    }
  }
  return pixels
}

export interface CharacterPixels {
  width: number
  height: number
  color: boolean
  pixels: boolean[] | number[]
  /** Which baked atlas supplied the pixels (provenance for handoff badges). */
  source?: 'bitmap' | 'emoji' | 'bedstead' | 'terminal' | 'mosaic'
}

/**
 * Resolve a catalogue entry to a pixel bitmap for Pixel-tab handoff.
 *
 * Order: the entry's own `bitmap` (sprite/BOB stamps), then the deterministic
 * emoji atlas (12×12 colour indices), then Bedstead (12×20 mono rows baked
 * from the committed seed JSON), then Terminal/Press Start (8×8 mono). A
 * non-null result is the contract behind the `deterministic-bitmap`
 * classification. Returns null for platform-fallback entries (and for
 * teletext mosaics, which are procedural — `characterToMosaic` resolves
 * those) rather than inventing host-dependent pixels.
 */
export function characterToPixels(entry: CharacterCatalogueEntry, counter?: WorkCounter): CharacterPixels | null {
  // One atlas lookup per call (Macro D `atlasResolution` budget). The bitmap
  // fast path still counts: a render pass resolving N entries charges N.
  const budget = counter ?? workCounterFor('atlasResolution')
  budget.charge(1)
  if (entry.bitmap) {
    return { width: entry.bitmap.width, height: entry.bitmap.height, color: false, pixels: [...entry.bitmap.pixels], source: 'bitmap' }
  }
  const bitmapId = entry.bitmapId
  if (bitmapId && bitmapId in EMOJI_ATLAS.glyphs) {
    const glyph = EMOJI_ATLAS.glyphs[bitmapId as keyof typeof EMOJI_ATLAS.glyphs]
    return { width: EMOJI_ATLAS.cellW, height: EMOJI_ATLAS.cellH, color: true, pixels: [...glyph], source: 'emoji' }
  }
  if (bitmapId && bitmapId in ICON_ATLAS.glyphs) {
    const glyph = ICON_ATLAS.glyphs[bitmapId as keyof typeof ICON_ATLAS.glyphs]
    return { width: ICON_ATLAS.cellW, height: ICON_ATLAS.cellH, color: false, pixels: Array.from(glyph, (v) => v !== 0), source: 'bitmap' }
  }
  if (bitmapId && bitmapId in BEDSTEAD_PIXELS.glyphs) {
    const rows = BEDSTEAD_PIXELS.glyphs[bitmapId as keyof typeof BEDSTEAD_PIXELS.glyphs]
    return { width: BEDSTEAD_PIXELS.glyphW, height: BEDSTEAD_PIXELS.glyphH, color: false, pixels: hexRowsToPixels(rows, BEDSTEAD_PIXELS.glyphW), source: 'bedstead' }
  }
  if (bitmapId && bitmapId in TERMINAL_PIXELS.glyphs) {
    const rows = TERMINAL_PIXELS.glyphs[bitmapId as keyof typeof TERMINAL_PIXELS.glyphs]
    return { width: TERMINAL_PIXELS.glyphW, height: TERMINAL_PIXELS.glyphH, color: false, pixels: hexRowsToPixels(rows, TERMINAL_PIXELS.glyphW), source: 'terminal' }
  }
  return null
}

/** Teletext mosaic pattern for an entry, when it carries one (bits + separated flag). */
export function characterToMosaic(entry: CharacterCatalogueEntry): MosaicPattern | null {
  if (entry.mosaic) return { bits: entry.mosaic.bits, separated: entry.mosaic.separated }
  return entry.kind === 'teletext-mosaic' ? { bits: 0, separated: false } : null
}

export interface CharacterCatalogueDocument {
  format: 'ucode-character-catalogue-v1'
  version: 1
  entries: CharacterCatalogueEntry[]
}

export function serializeCharacterCatalogue(entries: readonly CharacterCatalogueEntry[]): CharacterCatalogueDocument {
  return {
    format: 'ucode-character-catalogue-v1',
    version: 1,
    entries: entries.map(item => ({
      ...item,
      tags: [...(item.tags ?? [])],
      registers: [...item.registers],
      ...(item.bitmap ? { bitmap: clonePixelAsset(item.bitmap) } : {}),
      ...(item.frames ? { frames: item.frames.map(clonePixelAsset) } : {}),
    })),
  }
}

export function deserializeCharacterCatalogue(value: unknown): CharacterCatalogueEntry[] {
  if (!value || typeof value !== 'object') throw new Error('Invalid character catalogue')
  const document = value as Partial<CharacterCatalogueDocument>
  if (document.format !== 'ucode-character-catalogue-v1' || document.version !== 1 || !Array.isArray(document.entries)) {
    throw new Error('Unsupported character catalogue format')
  }
  const seenIds = new Set<string>()
  return document.entries.map((item, index): CharacterCatalogueEntry => {
    const metrics = item?.metrics
    const fail = (): never => { throw new Error(`Invalid character catalogue entry ${index}`) }
    if (!item || typeof item.id !== 'string' || !item.id ||
        typeof item.kind !== 'string' || !CHARACTER_KINDS.has(item.kind as CharacterAssetKind) ||
        item.version !== 1 || typeof item.label !== 'string' || !item.label ||
        typeof item.preview !== 'string' || !item.preview ||
        !metrics || typeof metrics !== 'object' ||
        !Number.isFinite(metrics.width) || metrics.width <= 0 ||
        !Number.isFinite(metrics.height) || metrics.height <= 0 ||
        !Array.isArray(item.tags) || !item.tags.length || !item.tags.every(tag => typeof tag === 'string' && tag) ||
        !Array.isArray(item.registers) || !item.registers.length ||
        !item.registers.every(register => CHARACTER_REGISTERS.has(register)) ||
        typeof item.rendering !== 'string' || !CHARACTER_RENDERINGS.has(item.rendering as CharacterCatalogueEntry['rendering']) ||
        typeof item.provenance !== 'string' || !item.provenance ||
        typeof item.license !== 'string' || !item.license ||
        (item.curated !== undefined && typeof item.curated !== 'boolean') ||
        (item.mosaic !== undefined && (!item.mosaic || typeof item.mosaic !== 'object' ||
          !Number.isInteger(item.mosaic.bits) || item.mosaic.bits < 0 || item.mosaic.bits > 63 ||
          typeof item.mosaic.separated !== 'boolean')) ||
        (item.frameDurationMs !== undefined && (!Array.isArray(item.frameDurationMs) ||
          !item.frameDurationMs.every(d => Number.isFinite(d) && d > 0))) ||
        (item.bitmap !== undefined && !isPixelAsset(item.bitmap)) ||
        (item.frames !== undefined && (!item.bitmap || !Array.isArray(item.frames) || !item.frames.length ||
          !item.frames.every(frame => isPixelAsset(frame) && frame.width === item.bitmap!.width && frame.height === item.bitmap!.height))) ||
        (item.frameDurationMs !== undefined && item.frames !== undefined && item.frameDurationMs.length !== item.frames.length)) {
      fail()
    }
    const entry = item as CharacterCatalogueEntry
    // Interchange hardening: ids unique, grapheme agrees with preview, and a
    // declared deterministic bitmapId must resolve in a baked atlas (or be
    // carried by the entry's own bitmap).
    if (seenIds.has(entry.id)) fail()
    seenIds.add(entry.id)
    if (entry.grapheme !== undefined) {
      const expected = toGrapheme(entry.preview)
      if (!entry.grapheme || entry.grapheme.text !== expected.text || entry.grapheme.id !== expected.id ||
          !Array.isArray(entry.grapheme.codePoints) || entry.grapheme.codePoints.length !== expected.codePoints.length ||
          entry.grapheme.codePoints.some((cp, i) => cp !== expected.codePoints[i])) fail()
    }
    if (entry.bitmapId !== undefined) {
      const known = entry.bitmapId in EMOJI_ATLAS.glyphs || entry.bitmapId in ICON_ATLAS.glyphs || entry.bitmapId in BEDSTEAD_PIXELS.glyphs || entry.bitmapId in TERMINAL_PIXELS.glyphs
      if (!known && !entry.bitmap) fail()
    }
    if (entry.rendering === 'deterministic-bitmap' && !entry.bitmap && !entry.bitmapId) fail()
    return entry
  })
}
