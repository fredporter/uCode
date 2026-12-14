import {
  buildCharacterCatalogue,
  glyphCollection,
  liveStatusAttributes,
  searchCharacterCatalogue,
  type CharacterCatalogueCategory,
  type CharacterCatalogueEntry,
  type CharacterRegister,
  type SurfaceStore,
} from '@udos/gridcore'

export interface GlyphPanelWidgetOptions {
  store: SurfaceStore
  /** Catalogue entries (default: the built GridCore catalogue). */
  entries?: readonly CharacterCatalogueEntry[]
}

/** Kind filter chips offered by the panel (category values). */
export const GLYPH_PANEL_KINDS: readonly CharacterCatalogueCategory[] = [
  'all', 'glyph', 'icon', 'symbol', 'emoji', 'teletext-mosaic', 'sprite', 'bob',
] as const

/**
 * Shared catalogue panel for the Pixel/Grid/Layer tabs: search over one
 * catalogue, kind filter chips, contextual register derived from the active
 * tab (square in Terminal/Pixel/Grid, reading in Teletext — no register
 * switch control), default 4-family collection view, and honest rendering
 * badges. Actions: send-to-Pixel (deterministic bitmaps only),
 * stamp-to-Grid (grapheme-safe / lossless bitmap), new-layer-with-asset.
 * One panel instance is shared by TabHost across tabs, per Sprint F3/F4.
 */
export class GlyphPanelWidget {
  private root: HTMLDivElement
  private gridEl: HTMLDivElement
  private statusEl: HTMLSpanElement
  private entries: readonly CharacterCatalogueEntry[]
  private query = ''
  private kind: CharacterCatalogueCategory = 'all'
  private unsubscribe: () => void

  constructor(options: GlyphPanelWidgetOptions) {
    const { store } = options
    this.entries = options.entries ?? buildCharacterCatalogue()
    this.root = document.createElement('div')
    this.root.style.display = 'flex'
    this.root.style.flexDirection = 'column'
    this.root.style.gap = '4px'
    const header = document.createElement('div')
    header.style.display = 'flex'
    header.style.gap = '4px'
    const search = document.createElement('input')
    search.placeholder = 'Search glyphs, names, uCode IDs…'
    search.setAttribute('aria-label', 'Search glyphs, names and uCode IDs')
    search.addEventListener('input', () => {
      this.query = search.value
      this.refresh(store)
    })
    header.appendChild(search)
    this.statusEl = document.createElement('span')
    const attrs = liveStatusAttributes(); this.statusEl.setAttribute('role', attrs.role); this.statusEl.setAttribute('aria-live', attrs['aria-live']); this.statusEl.setAttribute('aria-atomic', attrs['aria-atomic'])
    header.appendChild(this.statusEl)
    this.root.appendChild(header)
    const chips = document.createElement('div')
    chips.style.display = 'flex'
    chips.style.flexWrap = 'wrap'
    chips.style.gap = '2px'
    for (const kind of GLYPH_PANEL_KINDS) {
      const chip = document.createElement('button')
      chip.textContent = kind === 'all' ? 'All' : kind
      chip.title = kind === 'all' ? 'Show every kind' : `Filter to ${kind}`
      chip.setAttribute('aria-label', kind === 'all' ? 'Show every kind' : `Filter to ${kind}`)
      chip.setAttribute('aria-pressed', this.kind === kind ? 'true' : 'false')
      chip.addEventListener('click', () => {
        this.kind = kind
        this.refresh(store)
      })
      chips.appendChild(chip)
    }
    this.root.appendChild(chips)
    this.gridEl = document.createElement('div')
    this.gridEl.style.display = 'flex'
    this.gridEl.style.flexWrap = 'wrap'
    this.gridEl.style.gap = '2px'
    this.gridEl.style.maxHeight = '180px'
    this.gridEl.style.overflowY = 'auto'
    this.root.appendChild(this.gridEl)
    this.unsubscribe = store.subscribe(() => this.refresh(store))
    this.refresh(store)
  }

  /** Register from the active tab: Teletext tab → reading, everything else square. */
  registerForTab(store: SurfaceStore): CharacterRegister {
    return store.getActiveTab() === 'teletext' ? 'reading' : 'square'
  }

  getKind(): CharacterCatalogueCategory { return this.kind }

  /**
   * Entries currently shown. Text/kind search runs over the full catalogue
   * filtered by the contextual register; with no query the default
   * 4-family collection is kept. A kind chip other than All always searches
   * the full catalogue so icons/symbols/BOBs are reachable without typing.
   */
  visibleEntries(store?: SurfaceStore): CharacterCatalogueEntry[] {
    const register = store ? this.registerForTab(store) : undefined
    const text = this.query.trim()
    // Register scoping applies only in the Teletext (reading) tab; the square
    // tabs show every kind. Default collection (no query/kind) is unchanged.
    const scoped = register === 'reading' ? { register } : {}
    if (text || this.kind !== 'all') {
      return searchCharacterCatalogue(this.entries, {
        text: text || undefined,
        category: this.kind,
        ...scoped,
        limit: 240,
      })
    }
    // Default collection unchanged by design (register scoping applies to
    // search/filter results, where the full catalogue is in play). The emoji
    // cap is the catalogue's own count when present, not a hard-coded 103.
    return glyphCollection(this.entries, { limits: { teletext: 24, terminal: 94, sprite: 12, emoji: Number.POSITIVE_INFINITY } })
  }

  private badge(entry: CharacterCatalogueEntry): string {
    if (entry.curated) return 'curated'
    if (entry.rendering === 'deterministic-bitmap') return 'deterministic'
    if (entry.rendering === 'font-atlas') return 'font-atlas'
    if (entry.rendering === 'procedural') return 'procedural'
    return 'platform-fallback (uncurated)'
  }

  private buildChip(store: SurfaceStore, entry: CharacterCatalogueEntry): HTMLButtonElement {
    const chip = document.createElement('button')
    chip.textContent = `${entry.preview} ${this.badge(entry)}`
    chip.title = `${entry.label} · ${entry.kind} · ${entry.rendering} · ${entry.id}`
    chip.setAttribute('aria-label', `${entry.label}, ${entry.kind}, ${entry.rendering}`)
    chip.addEventListener('click', () => {
      store.setCataloguePick(entry.id)
      const picked = this.entries.find(item => item.id === entry.id)
      if (!picked) return
      if (store.getActiveTab() === 'pixel') {
        const sent = store.sendCharacterToPixel(picked)
        if (!sent) this.statusEl.textContent = `${entry.label}: no deterministic bitmap (platform-fallback)`
      } else if (store.getActiveTab() === 'layer') {
        store.createLayerFromCharacter(picked)
      } else {
        store.stampCharacterToGrid(picked, 0, 0)
      }
    })
    return chip
  }

  refresh(store: SurfaceStore): void {
    const visible = this.visibleEntries(store)
    this.gridEl.innerHTML = ''
    for (const entry of visible) this.gridEl.appendChild(this.buildChip(store, entry))
    const pick = store.getCataloguePick()
    const picked = pick ? this.entries.find(entry => entry.id === pick) : undefined
    this.statusEl.textContent = picked
      ? `${picked.preview} ${picked.label} · ${picked.rendering} · ${picked.id}`
      : `${visible.length} glyphs`
  }

  getElement(): HTMLDivElement {
    return this.root
  }

  destroy(): void {
    this.unsubscribe()
    this.root.remove()
  }
}
