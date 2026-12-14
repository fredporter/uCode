import {
  SurfaceStore,
  TerminalSurface,
  TABS,
  type BuilderContext,
  type GridAction,
  type TabId,
} from '@udos/gridcore'
import { TerminalWidget } from '../widgets/TerminalWidget'
import { TeletextWidget } from '../widgets/TeletextWidget'
import { PixelWidget } from '../widgets/PixelWidget'
import { GridWidget } from '../widgets/GridWidget'
import { LayerWidget } from '../widgets/LayerWidget'
import { GlyphPanelWidget } from '../widgets/GlyphPanelWidget'

export interface TabHostOptions {
  store?: SurfaceStore
  width?: number
  height?: number
  target?: HTMLElement
  /** Directory URL of the exported After Hours edition, mounted at P700. */
  afterHoursUrl?: string
  afterHoursPage?: number
  /**
   * Canonical vault-reader context seam (F2 S2/D2): passed through to the
   * Teletext widget so the Teletext tab renders via
   * `teletextContent`/`renderReaderTeletextPage`. The host owns fetching
   * (uCore `/api/library/search`); TabHost never fetches.
   */
  teletextBuilderContext?: BuilderContext | (() => BuilderContext)
  /** Connectivity probe seam, passed through to the Teletext widget. */
  teletextIsOnline?: () => boolean
  /**
   * Subpage auto-rotation interval (ms) for the Teletext widget (Sprint E
   * close-out). Defaults to 4000; `0` disables rotation.
   */
  teletextSubpageRotationMs?: number
  /**
   * Remote PTY WebSocket URL for the Terminal tab (Sprint 2 T4/T5). When set,
   * the Terminal widget drives the unified shell-first PTY; when absent the
   * Terminal runs in local (mock-dispatcher) mode.
   */
  terminalWsUrl?: string
  /** Host-supplied session id for reconnect across tab switches. */
  terminalSessionId?: string
  /**
   * Opt-in localStorage autosave key (Sprint 7 CP2). When set, the host
   * restores a previously autosaved `ucode-project-v1` document on
   * construction and writes it back (debounced) whenever the shared store
   * is dirty. Absent => zero storage access; embedders are unaffected.
   */
  persistKey?: string
  /** Storage seam for tests; defaults to `globalThis.localStorage`. */
  persistStorage?: Pick<Storage, 'getItem' | 'setItem'>
  /** Autosave debounce (ms). Defaults to 250; `0` writes synchronously. */
  persistDebounceMs?: number
}

/** Maximum autosaved project size accepted/written (1 MiB, Sprint 7 CP2). */
const MAX_PERSIST_CHARS = 1024 * 1024

/**
 * Embeddable tab host for the five uCode tabs (Terminal, Teletext, Pixel,
 * Grid, Layer). Pixel/Grid/Layer are interactive editors over the shared
 * SurfaceStore (not previews); one GlyphPanel is shared across them.
 * File save/load (download + file-open, clipboard as a secondary copy on
 * save) and dirty state live in the toolbar; `applyGridAction` is the
 * shared pan/zoom/drag entry point.
 */
export class TabHost {
  private store: SurfaceStore
  private root: HTMLDivElement
  private tabBar: HTMLDivElement
  private content: HTMLDivElement
  private saveBar: HTMLDivElement
  private saveStatus: HTMLSpanElement
  private buttons: Map<TabId, HTMLButtonElement> = new Map()
  private terminal: TerminalWidget
  private teletext: TeletextWidget
  private pixel: PixelWidget
  private grid: GridWidget
  private layer: LayerWidget
  private glyphs: GlyphPanelWidget
  private unsubscribe: () => void
  private lastDragPoint: { x: number; y: number } | null = null
  private fileInput: HTMLInputElement | null = null
  private readonly persistKey?: string
  private readonly persistStorage?: Pick<Storage, 'getItem' | 'setItem'>
  private readonly persistDebounceMs: number
  private persistTimer: ReturnType<typeof setTimeout> | null = null
  private restoringPersist = false
  private lastPersistedTab: string | null = null
  private keydownListener: (event: KeyboardEvent) => void

  constructor(options: TabHostOptions = {}) {
    this.persistKey = options.persistKey
    this.persistDebounceMs = options.persistDebounceMs ?? 250
    if (options.persistStorage) this.persistStorage = options.persistStorage
    else if (options.persistKey) {
      try { this.persistStorage = globalThis.localStorage } catch { this.persistStorage = undefined }
    }
    this.keydownListener = (event: KeyboardEvent) => this.handleTabShortcut(event)
    this.store = options.store ?? new SurfaceStore()
    const width = options.width ?? 960
    const height = options.height ?? 600

    this.root = document.createElement('div')
    this.root.style.display = 'flex'
    this.root.style.flexDirection = 'column'

    this.tabBar = document.createElement('div')
    this.tabBar.setAttribute('role', 'tablist')
    this.tabBar.setAttribute('aria-label', 'uCode tabs')
    this.tabBar.style.display = 'flex'
    this.tabBar.style.gap = '4px'
    this.tabBar.style.padding = '4px'

    this.saveBar = document.createElement('div')
    this.saveBar.style.display = 'flex'
    this.saveBar.style.gap = '4px'
    this.saveBar.style.padding = '0 4px 4px'
    this.saveStatus = document.createElement('span')
    const saveButton = document.createElement('button')
    saveButton.textContent = 'Save project'
    saveButton.addEventListener('click', () => this.saveProject())
    const loadButton = document.createElement('button')
    loadButton.textContent = 'Load project'
    loadButton.addEventListener('click', () => this.loadProject())
    this.fileInput = document.createElement('input')
    this.fileInput.type = 'file'
    this.fileInput.accept = '.json,application/json'
    this.fileInput.style.display = 'none'
    this.fileInput.addEventListener('change', () => {
      void this.handleLoadFile()
    })
    this.saveBar.appendChild(saveButton)
    this.saveBar.appendChild(loadButton)
    this.saveBar.appendChild(this.fileInput)
    this.saveBar.appendChild(this.saveStatus)

    this.content = document.createElement('div')
    this.content.style.flex = '1'
    this.content.style.position = 'relative'
    this.content.style.overflow = 'auto'

    this.root.appendChild(this.tabBar)
    this.root.appendChild(this.saveBar)
    this.root.appendChild(this.content)

    TABS.forEach((tab, index) => {
      const btn = document.createElement('button')
      btn.textContent = tab
      btn.setAttribute('role', 'tab')
      btn.setAttribute('id', `ucode-tab-${tab}`)
      btn.setAttribute('aria-controls', 'ucode-tab-content')
      btn.setAttribute('aria-selected', 'false')
      btn.tabIndex = -1
      btn.title = `Ctrl/Cmd+${index + 1}`
      btn.addEventListener('click', () => this.store.setActiveTab(tab))
      this.tabBar.appendChild(btn)
      this.buttons.set(tab, btn)
    })
    this.content.setAttribute('role', 'tabpanel')
    this.content.setAttribute('id', 'ucode-tab-content')
    // Host-level Ctrl/Cmd+1..5 tab shortcuts (Sprint 7 CP1). Attached to
    // the root only, so embedders' own key handling outside the host is
    // not intercepted; removed in destroy().
    this.root.addEventListener('keydown', this.keydownListener)

    this.terminal = new TerminalWidget({
      width,
      height,
      zoom: 'auto',
      borderMode: 1,
      displayMode: 'teletext',
      palette: 'teletext',
      font: 'press-start-2p',
      // D3: exact square-register 16:9 default surface (single-sourced
      // as DEFAULT_TERMINAL_COLS/ROWS in gridcore; Sprint 2 T2).
      surface: new TerminalSurface(),
      terminalWsUrl: options.terminalWsUrl,
      terminalSessionId: options.terminalSessionId,
      onTeletextNavigate: (page: number) => this.store.navigateToTeletext(page),
    })
    this.teletext = new TeletextWidget({
      width,
      height,
      zoom: 'auto',
      borderMode: 1,
      displayMode: 'teletext',
      palette: 'teletext',
      font: 'teletext50',
      afterHoursUrl: options.afterHoursUrl,
      afterHoursPage: options.afterHoursPage,
      builderContext: options.teletextBuilderContext,
      isOnline: options.teletextIsOnline,
      subpageRotationMs: options.teletextSubpageRotationMs,
    })
    this.pixel = new PixelWidget({ store: this.store, width, height })
    this.grid = new GridWidget({ store: this.store, width, height })
    this.layer = new LayerWidget({ store: this.store, width, height })
    this.glyphs = new GlyphPanelWidget({ store: this.store })

    // Restore an autosaved project before subscribing/rendering so the
    // restored document is the first paint and does not re-trigger autosave.
    const restored = this.restorePersisted()
    if (!this.persistKey) this.lastPersistedTab = this.store.getActiveTab()
    this.unsubscribe = this.store.subscribe(() => {
      this.renderActive()
      if (!this.restoringPersist) this.schedulePersist()
    })

    if (options.target) options.target.appendChild(this.root)
    this.renderActive()
    if (restored) this.saveStatus.textContent = 'restored autosave (clean)'
  }

  /**
   * Serialize the shared project (ucode-project-v1) to JSON, download it as
   * `ucode-project.json`, and copy it to the clipboard as a secondary channel.
   * Returns the JSON string either way.
   */
  saveProject(): string {
    const json = JSON.stringify(this.store.serializeProject())
    this.store.markAllSaved()
    // Explicit file save supersedes the autosave copy: keep the stored
    // value current so a reload restores exactly what was saved.
    if (this.persistKey) this.persistNow(json)
    this.saveStatus.textContent = 'saved (clean)'
    this.downloadProject(json)
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(json).catch(() => undefined)
    }
    return json
  }

  private downloadProject(json: string): void {
    const doc = typeof document === 'undefined' ? null : document
    if (!doc || typeof URL === 'undefined' || !URL.createObjectURL) return
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = doc.createElement('a')
    anchor.href = url
    anchor.download = 'ucode-project.json'
    anchor.click()
    URL.revokeObjectURL?.(url)
  }

  /** Load a ucode-project-v1 JSON string (throws on invalid documents). */
  loadProject(json?: string): void {
    if (json === undefined) {
      // No argument: open the file picker (the toolbar Load button).
      this.fileInput?.click()
      this.saveStatus.textContent = 'choose a project file…'
      return
    }
    const text = json ?? ''
    if (!text.trim()) throw new Error('No project JSON to load')
    this.store.loadProject(JSON.parse(text))
    this.saveStatus.textContent = 'loaded (clean)'
    this.renderActive()
  }

  private async handleLoadFile(): Promise<void> {
    const input = this.fileInput
    if (!input) return
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    try {
      const text = await file.text()
      this.loadProject(text)
    } catch (error) {
      // Invalid file: surface the problem, leave the live document untouched.
      this.saveStatus.textContent = `load failed: ${error instanceof Error ? error.message : String(error)}`
    }
  }

  /**
   * Host-level tab shortcut: Ctrl/Cmd+1..5 selects terminal..layer.
   * Plain digits are deliberately unused (they collide with Teletext page
   * entry and Terminal typing). Editing contexts (input/textarea/select/
   * contentEditable, IME composition) never switch tabs, so text entry and
   * the editors' own Ctrl chords (undo/copy/…) are untouched.
   */
  private handleTabShortcut(event: KeyboardEvent): void {
    if (event.isComposing) return
    const target = event.target as HTMLElement | null
    const tag = target?.tagName ?? ''
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
    if (target?.isContentEditable) return
    if (!event.ctrlKey && !event.metaKey) return
    if (event.altKey) return
    const index = ['1', '2', '3', '4', '5'].indexOf(event.key)
    if (index < 0) return
    const tab = TABS[index]
    if (!tab) return
    event.preventDefault()
    this.store.setActiveTab(tab)
  }

  /** Restore an autosaved project; any failure leaves the live document untouched. */
  private restorePersisted(): boolean {
    if (!this.persistKey || !this.persistStorage) return false
    let raw: string | null
    try {
      raw = this.persistStorage.getItem(this.persistKey)
    } catch {
      return false
    }
    if (raw === null || raw === '') return false
    if (raw.length > MAX_PERSIST_CHARS) return false
    this.restoringPersist = true
    try {
      this.store.loadProject(JSON.parse(raw))
      this.lastPersistedTab = this.store.getActiveTab()
      return true
    } catch {
      return false
    } finally {
      this.restoringPersist = false
    }
  }

  /**
   * Debounced autosave: writes the shared project whenever the store is
   * dirty OR the active tab changed (the project document carries
   * `activeTab`, so a tab-only change must survive a reload too).
   */
  private schedulePersist(): void {
    if (!this.persistKey || !this.persistStorage) return
    if (!this.store.dirty && this.store.getActiveTab() === this.lastPersistedTab) return
    if (this.persistTimer !== null) clearTimeout(this.persistTimer)
    if (this.persistDebounceMs <= 0) {
      this.persistTimer = null
      this.persistNow()
      return
    }
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null
      this.persistNow()
    }, this.persistDebounceMs)
  }

  private persistNow(json?: string): void {
    if (!this.persistKey || !this.persistStorage) return
    try {
      const text = json ?? JSON.stringify(this.store.serializeProject())
      if (text.length > MAX_PERSIST_CHARS) return
      this.persistStorage.setItem(this.persistKey, text)
      this.lastPersistedTab = this.store.getActiveTab()
    } catch {
      // Quota/security failures must never break editing; keep the live
      // document untouched and just skip this autosave round.
      this.saveStatus.textContent = 'autosave unavailable'
    }
  }

  /** Shared GridAction entry point: pan/zoom/drag forwarded to the active editor viewport. */
  applyGridAction(action: GridAction): void {
    const viewport = this.activeViewport()
    if (!viewport) return
    if (action.type === 'pan') {
      viewport.panBy(action.dx, action.dy)
    } else if (action.type === 'zoom') {
      viewport.setZoom(viewport.getZoom() * (1 + action.delta), action.anchor)
    } else if (action.type === 'drag') {
      if (action.phase === 'start') {
        this.lastDragPoint = { x: action.at.x, y: action.at.y }
      } else if (action.phase === 'move' && this.lastDragPoint) {
        viewport.panBy(action.at.x - this.lastDragPoint.x, action.at.y - this.lastDragPoint.y)
        this.lastDragPoint = { x: action.at.x, y: action.at.y }
      } else if (action.phase === 'end') {
        this.lastDragPoint = null
      }
    }
  }

  private activeViewport() {
    const tab = this.store.getActiveTab()
    if (tab === 'pixel') return this.pixel.getViewport()
    if (tab === 'grid') return this.grid.getViewport()
    if (tab === 'layer') return this.layer.getViewport()
    return null
  }

  private renderActive(): void {
    const tab = this.store.getActiveTab()
    this.content.innerHTML = ''
    this.saveStatus.textContent = this.store.dirty ? 'unsaved changes' : 'clean'

    for (const [id, btn] of this.buttons) {
      btn.style.fontWeight = id === tab ? 'bold' : 'normal'
      btn.setAttribute('aria-selected', id === tab ? 'true' : 'false')
      btn.tabIndex = id === tab ? 0 : -1
    }

    if (tab === 'terminal') {
      const el = this.terminal.getElement()
      if (el) this.content.appendChild(el)
      // Attach keyboard/controls and connect the PTY transport on mount
      // (Sprint 2 T4). A tab switch away does not destroy the widget, so
      // the server session survives; destroy() closes the transport only.
      this.terminal.attachKeyboardInput(this.content)
      this.terminal.render()
    } else if (tab === 'teletext') {
      const page = this.store.consumeTeletextPage()
      if (page !== null) void this.teletext.navigateToPage(page)
      // Positioned wrapper so the widget-owned graphics panel (F2 S4/D6)
      // anchors inside the viewport, not a TabHost toolbar.
      const teletextHost = document.createElement('div')
      teletextHost.style.position = 'relative'
      teletextHost.style.width = '100%'
      teletextHost.style.height = '100%'
      teletextHost.appendChild(this.teletext.getElement())
      this.teletext.attachGraphicsPanel(teletextHost)
      this.content.appendChild(teletextHost)
      // The shipped host must drive the reader (F2 S2): keyboard/pointer/
      // swipe input, the polite status live region, and connectivity
      // recovery are attached on mount. attachPageNavigation is additive
      // per call, so guard against duplicate listeners on tab re-entry.
      this.teletext.attachPageNavigation(teletextHost)
      this.teletext.attachStatus(this.content)
      this.teletext.attachConnectivity()
      this.teletext.render()
    } else if (tab === 'pixel') {
      this.pixel.refresh(this.store)
      this.content.appendChild(this.pixel.getElement())
      this.content.appendChild(this.glyphs.getElement())
    } else if (tab === 'grid') {
      this.grid.refresh(this.store)
      this.content.appendChild(this.grid.getElement())
      this.content.appendChild(this.glyphs.getElement())
    } else if (tab === 'layer') {
      this.layer.refresh(this.store)
      this.content.appendChild(this.layer.getElement())
      this.content.appendChild(this.glyphs.getElement())
    }
  }

  getTerminalWidget(): TerminalWidget { return this.terminal }

  getElement(): HTMLDivElement {
    return this.root
  }

  getStore(): SurfaceStore {
    return this.store
  }

  getPixelWidget(): PixelWidget { return this.pixel }
  getGridWidget(): GridWidget { return this.grid }
  getLayerWidget(): LayerWidget { return this.layer }
  getGlyphPanel(): GlyphPanelWidget { return this.glyphs }

  destroy(): void {
    this.unsubscribe()
    this.root.removeEventListener('keydown', this.keydownListener)
    if (this.persistTimer !== null) {
      clearTimeout(this.persistTimer)
      this.persistTimer = null
      // Flush a pending autosave so the last edit survives teardown.
      if (this.persistKey && this.store.dirty) this.persistNow()
    }
    this.terminal.destroy()
    this.teletext.destroy()
    this.pixel.destroy()
    this.grid.destroy()
    this.layer.destroy()
    this.glyphs.destroy()
    this.root.remove()
  }
}
