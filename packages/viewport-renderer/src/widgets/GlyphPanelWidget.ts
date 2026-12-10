import {
  buildCharacterCatalogue,
  glyphCollection,
  searchCharacterCatalogue,
  type CharacterCatalogueEntry,
  type SurfaceStore,
} from '@udos/gridcore'

export interface GlyphPanelWidgetOptions {
  store: SurfaceStore
  /** Catalogue entries (default: the built GridCore catalogue). */
  entries?: readonly CharacterCatalogueEntry[]
}

/**
 * Shared catalogue panel for the Pixel/Grid/Layer tabs: search over one
 * catalogue, default 4-family collection view, and honest rendering badges.
 * Actions: send-to-Pixel (deterministic bitmaps only), stamp-to-Grid
 * (grapheme-safe), new-layer-with-glyph. One panel instance is shared by
 * TabHost across tabs, per the Sprint 5 reconciliation.
 */
export class GlyphPanelWidget {
  private root: HTMLDivElement
  private gridEl: HTMLDivElement
  private statusEl: HTMLSpanElement
  private entries: readonly CharacterCatalogueEntry[]
  private query = ''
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
    search.placeholder = 'Search glyphs…'
    search.addEventListener('input', () => {
      this.query = search.value
      this.refresh(store)
    })
    header.appendChild(search)
    this.statusEl = document.createElement('span')
    header.appendChild(this.statusEl)
    this.root.appendChild(header)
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

  /** Entries currently shown: text search over the full catalogue, else the 4-family collection. */
  visibleEntries(): CharacterCatalogueEntry[] {
    const text = this.query.trim()
    if (text) return searchCharacterCatalogue(this.entries, { text, limit: 120 })
    return glyphCollection(this.entries, { limits: { teletext: 24, terminal: 94, sprite: 12, emoji: 103 } })
  }

  private badge(entry: CharacterCatalogueEntry): string {
    if (entry.rendering === 'deterministic-bitmap') return 'deterministic'
    if (entry.rendering === 'font-atlas') return 'font-atlas'
    if (entry.rendering === 'procedural') return 'procedural'
    return 'platform-fallback (uncurated)'
  }

  private buildChip(store: SurfaceStore, entry: CharacterCatalogueEntry): HTMLButtonElement {
    const chip = document.createElement('button')
    chip.textContent = `${entry.preview} ${this.badge(entry)}`
    chip.title = `${entry.label} · ${entry.kind} · ${entry.rendering}`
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
    const visible = this.visibleEntries()
    this.gridEl.innerHTML = ''
    for (const entry of visible) this.gridEl.appendChild(this.buildChip(store, entry))
    const pick = store.getCataloguePick()
    const picked = pick ? this.entries.find(entry => entry.id === pick) : undefined
    this.statusEl.textContent = picked
      ? `${picked.preview} ${picked.label} · ${picked.rendering}`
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
