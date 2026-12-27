import type { Cell, Grid, GridBuffer } from '@udos/gridcore'
import {
  BUILTIN_MOSAIC_STAMPS,
  clearMosaicRect,
  cloneBuffer,
  createGrid,
  drawMosaicLine,
  drawMosaicRectangle,
  extractMosaicStamp,
  fillMosaicRegion,
  findMosaicStamp,
  gridToBuffer,
  imageToMosaicStamp,
  mosaicRect,
  nameMosaicStamp,
  paintMosaicDot,
  stampMosaic,
  type MosaicPoint,
  type MosaicRect,
  type MosaicStamp,
  type NamedMosaicStamp,
  type RgbaImage,
} from '@udos/gridcore'
import {
  actionFromControllerButton,
  actionFromKey,
  actionFromPoint,
  actionFromSwipe,
  AfterHoursProvider,
  TeletextSurface,
  TeletextPageProvider,
  bufferToGrid,
  composePageLoaders,
  dispatchTeletextAction,
  gridAction,
  hitTestGridRegions,
  loadAfterHoursEdition,
  moveGridRegionFocus,
  regionAccessibleName,
  renderReaderTeletextPage,
  teletextContent,
  teletextGeometry,
  teletextReaderRegions,
  DEFAULT_TELETEXT_PROFILE,
  TELETEXT_FASTEXT,
  type AfterHoursEdition,
  type BuilderContext,
  type GridActionEvent,
  type GridRegion,
  type ReaderTeletextPage,
  backTeletext,
  clearTeletextEntry,
  createTeletextReaderState,
  enterTeletextDigit,
  isTeletextPage,
  isTeletextSubpageHeld,
  toggleTeletextSubpageHold,
  liveStatusAttributes,
  navigateTeletext,
  retryTeletext,
  setTeletextStatus,
  teletextEntryLabel,
  teletextStatusText,
  type TeletextPage,
  type TeletextProfile,
  type TeletextReaderState,
} from '@udos/gridcore'
import { CanvasViewport } from '../canvas/CanvasViewport'
import { ViewportWidget, type CanvasViewportOptions } from '../core/ViewportWidget'

export interface TeletextWidgetOptions extends CanvasViewportOptions {
  surface?: TeletextSurface
  provider?: TeletextPageProvider
  /**
   * Page geometry profile. Defaults to the modern 74×25 reading register;
   * `classic` gives the authentic 40×25 MODE 7 compatibility view. An
   * explicit `surface` wins over this option.
   */
  profile?: TeletextProfile
  /**
   * After Hours pages exported by the uCodePlus engine. Mounted at
   * `afterHoursPage` (P700 by default) beside the catalogue, which keeps
   * P300–P310 for courses. The edition carries its own geometry
   * (`columns`/`rows`): a wide 80-column set opens an 80-column surface,
   * a classic 40-column set a 40-column one, whatever the viewport width.
   * With `afterHoursUrl` the geometry is unknown until the fetch lands, so
   * the surface opens at the explicit `profile` if given, else `wide` —
   * a host mounting a classic set by URL passes `profile: 'classic'`.
   */
  afterHours?: AfterHoursEdition[]
  /** Fetch the edition from a directory URL instead of passing the pages in. */
  afterHoursUrl?: string
  afterHoursPage?: number
  /**
   * Canonical vault-reader seam (F2 S2, decision D2): when supplied, pages
   * come from `teletextContent` + `renderReaderTeletextPage` (the canonical
   * GridCore reader path) instead of the control-code surface/provider.
   * The context is injected — live `/api/library/search` fetching stays in
   * the uCore host ([00afe]); this widget never fetches vault content.
   * May be a plain object or a getter so the host can mirror its async
   * vault state (loading/loaded/error) without re-mounting the widget.
   */
  builderContext?: BuilderContext | (() => BuilderContext)
  onNavigateBack?: () => void
  /**
   * Connectivity probe seam (F2 S1): defaults to `navigator.onLine` when the
   * host provides one. Injectable so tests and non-browser hosts can drive
   * the offline state without a real network stack.
   */
  isOnline?: () => boolean
  /**
   * Subpage auto-rotation interval in ms (Sprint E close-out). Defaults to
   * 4000; `0` disables rotation entirely. Rotation only runs in canonical
   * reader mode on a paged page (`subpages > 1`), never while held, in
   * graphics mode, or under reduced motion.
   */
  subpageRotationMs?: number
}

interface AttachedNavigation {
  container: HTMLElement
  keydown: (e: KeyboardEvent) => void
  pointerdown: (e: PointerEvent) => void
  pointerup: (e: PointerEvent) => void
  pointermove?: (e: PointerEvent) => void
}

export type TeletextGraphicsTool =
  | 'paint' | 'erase' | 'line' | 'rectangle' | 'fill' | 'stamp' | 'select'

export class TeletextWidget extends ViewportWidget {
  private viewport: CanvasViewport
  private surface: TeletextSurface
  private provider: TeletextPageProvider
  private numberBufferTimer: ReturnType<typeof setTimeout> | null = null
  /**
   * Canonical reader state (page/subpage/history/entry/status) — the single
   * history owner for this widget (F2 S1, decision D1). Every navigation
   * channel (digits, links, FASTEXT, swipe, controller, programmatic)
   * transitions through here; the surface's own pageStack is no longer
   * consulted on this path.
   */
  private readerState: TeletextReaderState = createTeletextReaderState()
  private onNavigateBack?: () => void
  private statusEl: HTMLSpanElement | null = null
  /** Connectivity seam; null probe means "unknown, assume online". */
  private isOnlineProbe: (() => boolean) | null
  private connectivityAttached = false
  private onConnectivityChange = (): void => {
    if (this.probeOnline() === false && this.readerState.status !== 'offline') {
      this.readerState = setTeletextStatus(this.readerState, 'offline')
      this.syncStatus()
      return
    }
    // Back online: a page that failed (or was held offline) reloads; a
    // healthy page just returns to ready.
    if (this.readerState.status === 'offline' || this.readerState.status === 'error') {
      this.readerState = retryTeletext(this.readerState)
      void this.loadCurrentPage()
    }
  }
  /**
   * Sprint F1: every input channel (keyboard/keypad, pointer, touch/pen,
   * swipe, synthetic controller) resolves through `teletextReaderRegions`
   * and `dispatchTeletextAction` — the same vocabulary the canonical suite
   * proves — instead of a widget-local keydown re-implementation.
   */
  private focusedRegionId: string | null = null
  private swipeStart: { x: number; y: number } | null = null
  private attached: AttachedNavigation[] = []
  /**
   * Canonical reader mode (F2 S2): set when a `BuilderContext` is supplied.
   * `readerPage`/`readerBuffer` hold the last rendered canonical page so
   * regions, subpages and (S4) graphics all read one source of truth; the
   * control-code surface is untouched on this path.
   */
  private builderContextSource: BuilderContext | (() => BuilderContext) | null = null
  private readerPage: ReaderTeletextPage | null = null
  private readerBuffer: GridBuffer | null = null
  /** Pressed-flash region id pending its clear timer (S3 visible pressed). */
  private pressedRegionId: string | null = null
  private pressedTimer: ReturnType<typeof setTimeout> | null = null
  /**
   * Subpage auto-rotation timer (Sprint E close-out), same widget-owned
   * pattern as `numberBufferTimer`/`pressedTimer`. Scheduled after a
   * successful reader-mode render of a paged page; manual steps reset it,
   * hold/navigation/graphics/destroy cancel it.
   */
  private subpageTimer: ReturnType<typeof setTimeout> | null = null
  private subpageRotationMs: number
  /**
   * Graphics authoring mode (F2 S4, decision D6): widget-owned collapsible
   * panel (Tool/Ink/Edit/Stamps) per Macro B — never a TabHost toolbar.
   * The snapshot transaction stack lives here for pass 1.
   */
  private mode: 'reader' | 'graphics' = 'reader'
  private graphicsPanel: HTMLElement | null = null
  private graphicsTool: TeletextGraphicsTool = 'paint'
  private graphicsColour = 7
  private graphicsStampId = 'sun'
  private customStamps: NamedMosaicStamp[] = []
  private graphicsBuffer: GridBuffer | null = null
  private graphicsUndo: GridBuffer[] = []
  private graphicsRedo: GridBuffer[] = []
  private strokeStartBuffer: GridBuffer | null = null
  private dragStart: MosaicPoint | null = null
  private dragMoved = false
  private selectionRect: MosaicRect | null = null
  private clipboardStamp: MosaicStamp | null = null
  private pasteOrigin: MosaicPoint = { x: 0, y: 0 }
  private graphicsPointerActive = false

  constructor(options: TeletextWidgetOptions) {
    super({
      ...options,
      font: 'teletext50',
      crtEffects: options.crtEffects ?? {
        scanlines: true,
        glow: true,
        vignette: true,
      },
    })

    const profile = options.profile ?? DEFAULT_TELETEXT_PROFILE
    const geometry = teletextGeometry(profile)
    // An in-memory edition is the geometry truth: its columns/rows size
    // the surface, and the profile follows the sanctioned register that
    // matches its width (40 classic, 74 reading, 80 wide). Forcing every
    // art edition to wide/80 left classic 40-column sets on an 80-column
    // surface. A URL edition cannot be measured yet, so it keeps the
    // explicit profile, or wide when none was given.
    const edition = options.afterHours?.[0]
    const editionCols = edition && Number.isFinite(edition.columns) && edition.columns > 0
      ? edition.columns
      : null
    const editionRows = edition && Number.isFinite(edition.rows) && edition.rows > 0
      ? edition.rows
      : null
    const editionProfile: TeletextProfile | null =
      editionCols === 40 ? 'classic'
        : editionCols === 74 ? 'reading'
          : editionCols === 80 ? 'wide'
            : null
    const urlEdition = !edition && Boolean(options.afterHoursUrl)
    this.surface = options.surface ?? new TeletextSurface({
      profile: editionProfile ?? (urlEdition && !options.profile ? 'wide' : profile),
      cols: editionCols ?? (urlEdition && !options.profile ? 80 : geometry.cols),
      rows: editionRows ?? geometry.rows,
    })

    this.provider = options.provider ?? new TeletextPageProvider()
    this.onNavigateBack = options.onNavigateBack
    this.builderContextSource = options.builderContext ?? null
    this.isOnlineProbe = options.isOnline ?? null
    this.subpageRotationMs = options.subpageRotationMs ?? 4000
    this.readerState = createTeletextReaderState(
      // An explicit surface may already sit on a page; otherwise P100.
      options.surface?.getCurrentPageNumber() || undefined,
    )

    // Set up page loader from provider, with After Hours mounted beside it
    const catalogue = this.provider.createPageLoader()
    this.surface.setPageLoader(
      options.afterHours?.length
        ? composePageLoaders(
            new AfterHoursProvider(options.afterHours, {
              firstPage: options.afterHoursPage ?? 700,
            }),
            catalogue,
          )
        : catalogue,
    )

    if (options.afterHoursUrl) {
      // Fetching is async; the catalogue serves pages until it resolves.
      void this.mountAfterHours(options.afterHoursUrl, options.afterHoursPage ?? 700)
    }

    // Wire surface changes to viewport re-render (surface path only; the
    // canonical reader path renders straight from the GridBuffer).
    this.surface.onDisplayChange(() => {
      if (!this.readerMode()) this.viewport.render(this.surface.getGrid())
    })

    this.viewport = new CanvasViewport({
      ...options,
      font: 'teletext50',
      crtEffects: options.crtEffects ?? {
        scanlines: true,
        glow: true,
        vignette: true,
      },
    })
  }

  /** Attach a polite live status region for page-navigation outcomes (F5). */
  attachStatus(container: HTMLElement): HTMLSpanElement {
    if (!this.statusEl) {
      this.statusEl = document.createElement('span')
      const attrs = liveStatusAttributes(); this.statusEl.setAttribute('role', attrs.role); this.statusEl.setAttribute('aria-live', attrs['aria-live']); this.statusEl.setAttribute('aria-atomic', attrs['aria-atomic'])
      container.appendChild(this.statusEl)
    }
    return this.statusEl
  }

  getStatusText(): string { return this.statusEl?.textContent ?? '' }

  /** Canonical reader state snapshot (page/history/entry/status). */
  getReaderState(): TeletextReaderState {
    return { ...this.readerState, history: [...this.readerState.history] }
  }

  isReducedMotion(): boolean {
    const v = this.viewport as unknown as { isReducedMotion?: () => boolean }
    return v.isReducedMotion?.() ?? false
  }

  /** Connectivity probe: injected seam, else `navigator.onLine`, else online. */
  private probeOnline(): boolean {
    if (this.isOnlineProbe) {
      try { return this.isOnlineProbe() } catch { return true }
    }
    const nav = (globalThis as { navigator?: { onLine?: boolean } }).navigator
    return nav?.onLine ?? true
  }

  /** Subscribe to browser connectivity changes (idempotent; removed by destroy). */
  attachConnectivity(): void {
    if (this.connectivityAttached) return
    const target = globalThis as unknown as {
      addEventListener?: (type: string, fn: () => void) => void
    }
    if (typeof target.addEventListener !== 'function') return
    target.addEventListener('online', this.onConnectivityChange)
    target.addEventListener('offline', this.onConnectivityChange)
    this.connectivityAttached = true
  }

  /** Publish the canonical status sentence (incl. pending entry) to the live region. */
  private syncStatus(): void {
    if (!this.statusEl) return
    const entryLabel = teletextEntryLabel(this.readerState)
    const status = teletextStatusText(this.readerState, this.currentSubpageTotal())
    this.statusEl.textContent = entryLabel ? `${entryLabel}. ${status}` : status
  }

  /**
   * Visible focus/pressed (F2 S3): mirror the focused region's bounds into
   * the viewport overlay. The fake viewports in tests record the rect via
   * `getFocusRect`/`getPressedRect` when they implement the seam; the real
   * CanvasViewport strokes them.
   */
  private syncFocusOverlay(): void {
    const viewport = this.viewport as unknown as {
      setFocusRect?: (r: { x: number; y: number; width: number; height: number } | null) => void
      setPressedRect?: (r: { x: number; y: number; width: number; height: number } | null) => void
    }
    const regions = this.buildReaderRegions()
    const focused = regions.find((r) => r.id === this.focusedRegionId) ?? null
    viewport.setFocusRect?.(focused ? { ...focused.bounds } : null)
    const pressed = regions.find((r) => r.id === this.pressedRegionId) ?? null
    viewport.setPressedRect?.(pressed ? { ...pressed.bounds } : null)
  }

  /** Flash the pressed outline for one region (cleared after ~180ms). */
  private flashPressed(regionId: string | null): void {
    this.pressedRegionId = regionId
    if (this.pressedTimer) clearTimeout(this.pressedTimer)
    this.syncFocusOverlay()
    if (!regionId) return
    this.pressedTimer = setTimeout(() => {
      this.pressedTimer = null
      this.pressedRegionId = null
      this.syncFocusOverlay()
    }, 180)
  }

  /**
   * Pending-entry / status overlay (F2 S3): while a `P2··` entry is pending
   * the status row shows the entry label; otherwise it shows the page +
   * subpage. Applied to a clone so the canonical buffer is never mutated.
   */
  private withStatusOverlay(buffer: GridBuffer): GridBuffer {
    const copy = cloneBuffer(buffer)
    const cols = copy[0]?.length ?? 0
    const row = copy[copy.length - 1]
    if (!row || cols === 0) return copy
    const entry = teletextEntryLabel(this.readerState)
    const text = entry
      ? entry
      : `P${this.readerState.page}${this.currentSubpageTotal() > 1 ? ` ${this.readerState.subpage + 1}/${this.currentSubpageTotal()}` : ''}`
    for (let x = 0; x < cols; x++) row[x] = { ...row[x], char: ' ', blink: false }
    for (let i = 0; i < text.length && i < cols; i++) row[i] = { ...row[i], char: text[i] }
    return copy
  }

  /** Render a buffer through the status overlay + focus sync (reader path). */
  private renderReaderBuffer(buffer: GridBuffer): void {
    this.viewport.render(bufferToGrid(this.withStatusOverlay(buffer)))
    this.syncFocusOverlay()
  }

  // ── Subpage auto-rotation (Sprint E close-out) ─────────────────────
  // Reader-mode only: surface-mode pages carry a subpage count but no
  // subpage bodies to re-render, so there is nothing to rotate through.
  // Every gate is re-checked at fire time (hold/mode/page may have moved).

  private cancelSubpageTimer(): void {
    if (this.subpageTimer) {
      clearTimeout(this.subpageTimer)
      this.subpageTimer = null
    }
  }

  /** (Re)arm rotation for the page just rendered; a no-op when gated off. */
  private scheduleSubpageRotation(): void {
    this.cancelSubpageTimer()
    if (!this.readerMode() || this.mode === 'graphics') return
    if (!(this.subpageRotationMs > 0)) return
    if (this.currentSubpageTotal() <= 1) return
    if (isTeletextSubpageHeld(this.readerState)) return
    if (this.isReducedMotion()) return
    const page = this.readerState.page
    this.subpageTimer = setTimeout(() => {
      this.subpageTimer = null
      if (!this.readerMode() || this.mode === 'graphics') return
      if (this.readerState.page !== page) return
      if (isTeletextSubpageHeld(this.readerState)) return
      if (this.isReducedMotion()) return
      if (this.currentSubpageTotal() <= 1) return
      this.readerState = {
        ...this.readerState,
        subpage: (this.readerState.subpage + 1) % this.currentSubpageTotal(),
      }
      this.announceSubpage()
      if (this.readerState.status === 'ready') this.scheduleSubpageRotation()
    }, this.subpageRotationMs)
  }

  /** HOLD toggle (`H`): freeze/resume rotation from the current screen. */
  toggleSubpageHold(): boolean {
    this.readerState = toggleTeletextSubpageHold(this.readerState)
    if (isTeletextSubpageHeld(this.readerState)) this.cancelSubpageTimer()
    else this.scheduleSubpageRotation()
    this.syncStatus()
    return true
  }

  /** Current hold state (canonical reader state). */
  isSubpageHeld(): boolean {
    return isTeletextSubpageHeld(this.readerState)
  }

  private currentSubpageTotal(): number {
    if (this.readerMode()) return this.readerPage?.subpages ?? 1
    const page = this.surface.getCurrentPage()
    if (page?.subpage !== undefined && page.subpage > 0) return page.subpage
    return 1
  }

  /** True when the canonical vault-reader path drives this widget (F2 S2). */
  private readerMode(): boolean {
    return this.builderContextSource !== null
  }

  /** Resolve the injected builder context (plain object or host getter). */
  private resolveBuilderContext(): BuilderContext | null {
    if (!this.builderContextSource) return null
    try {
      const ctx = typeof this.builderContextSource === 'function'
        ? (this.builderContextSource as () => BuilderContext)()
        : this.builderContextSource
      return ctx ?? null
    } catch {
      return null
    }
  }

  /**
   * Render the canonical reader page for `readerState.page`. Builder throws
   * surface as a reader `error` (message preserved) — the same contract the
   * surface path uses — never as an uncaught exception in the host.
   */
  private renderReaderPage(): boolean {
    const ctx = this.resolveBuilderContext()
    if (!ctx) return false
    const pageNumber = this.readerState.page
    try {
      const page = teletextContent(pageNumber, {
        ...ctx,
        teletextSubpage: this.readerState.subpage,
      })
      const buffer = renderReaderTeletextPage(pageNumber, page, {
        profile: this.surface.profile,
        cols: this.surface.cols,
        rows: this.surface.rows,
        subpage: this.readerState.subpage,
      })
      this.readerPage = page
      this.readerBuffer = buffer
      this.renderReaderBuffer(buffer)
      this.scheduleSubpageRotation()
      return true
    } catch (err) {
      this.readerPage = null
      this.readerBuffer = null
      this.readerState = setTeletextStatus(
        this.readerState, 'error', err instanceof Error ? err.message : String(err),
      )
      this.syncStatus()
      return false
    }
  }

  /** Last canonical reader buffer (graphics mode reads/writes this in S4). */
  getReaderBuffer(): GridBuffer | null {
    return this.readerBuffer
  }

  /** Re-render the current canonical page (host vault state changed). */
  refreshReaderPage(): boolean {
    if (!this.readerMode()) return false
    const ok = this.renderReaderPage()
    if (ok) {
      this.readerState = setTeletextStatus(this.readerState, 'ready')
      this.syncStatus()
    }
    return ok
  }

  /**
   * Load `readerState.page` through the surface and drive status from the
   * outcome: offline probe → `offline`; surface failure → `error` (message
   * preserved); success → `ready`. The surface's own error page still
   * renders, so the status sentence and the screen agree.
   */
  private async loadCurrentPage(): Promise<boolean> {
    const page = this.readerState.page
    if (this.probeOnline() === false) {
      this.readerState = setTeletextStatus(this.readerState, 'offline')
      this.syncStatus()
      return false
    }
    this.readerState = setTeletextStatus(this.readerState, 'loading')
    this.syncStatus()
    if (this.readerMode()) {
      const ok = this.renderReaderPage()
      if (ok) {
        this.readerState = setTeletextStatus(this.readerState, 'ready')
        this.syncStatus()
        this.announceFocusedRegion()
      }
      return ok
    }
    const ok = await this.surface.loadPage(page)
    if (ok) {
      this.readerState = setTeletextStatus(this.readerState, 'ready')
    } else {
      this.readerState = setTeletextStatus(this.readerState, 'error', this.surface.getLoadError())
    }
    this.syncStatus()
    if (ok) this.announceFocusedRegion()
    return ok
  }

  /** Retry the current page (the `R` key / connectivity recovery). */
  async retryCurrentPage(): Promise<boolean> {
    const before = this.readerState
    this.readerState = retryTeletext(this.readerState)
    if (this.readerState === before) return false
    return this.loadCurrentPage()
  }

  /** Navigate to a specific page number (single history owner: readerState). */
  async navigateToPage(pageNumber: number): Promise<void> {
    this.cancelEntryTimer()
    this.cancelSubpageTimer()
    this.readerState = navigateTeletext(this.readerState, pageNumber)
    await this.loadCurrentPage()
  }

  /** Semantic regions for the page currently on the surface (F1). */
  getReaderRegions(): GridRegion[] {
    return this.buildReaderRegions()
  }

  /** Currently focused semantic region id (spatial keyboard focus, F1). */
  getFocusedRegionId(): string | null {
    return this.focusedRegionId
  }

  /**
   * Fetch a mounted edition and add it to the loader, then redraw whatever page
   * is open. A missing edition must not break the Reader, so failures only warn.
   */
  private async mountAfterHours(url: string, firstPage: number): Promise<void> {
    try {
      const { provider } = await loadAfterHoursEdition(url, { firstPage })
      this.surface.setPageLoader(
        composePageLoaders(provider, this.provider.createPageLoader()),
      )
      if (this.readerMode()) this.refreshReaderPage()
      else if (this.surface.getCurrentPage()) await this.loadCurrentPage()
    } catch (error) {
      console.warn(`After Hours unavailable at ${url}: ${String(error)}`)
    }
  }

  /** Navigate back one step in the canonical reader history. */
  async goBack(): Promise<boolean> {
    this.cancelEntryTimer()
    this.cancelSubpageTimer()
    const before = this.readerState
    this.readerState = backTeletext(this.readerState)
    if (this.readerState === before || this.readerState.page === before.page) {
      // No history left: hand back to the host (Escape chain bottom).
      this.onNavigateBack?.()
      return false
    }
    return this.loadCurrentPage()
  }

  /** Get the underlying teletext surface */
  getSurface(): TeletextSurface {
    return this.surface
  }

  /** Get the canvas element for external attachment. */
  getElement(): HTMLCanvasElement {
    return this.viewport.getElement()
  }

  /**
   * Attach page navigation to any HTMLElement (Sprint F1): number-key entry,
   * spatial focus (arrows + Enter), pointer/touch activation and swipe, all
   * resolving through the canonical `GridAction` bindings. Listeners are
   * removed by `destroy()` — the previous document listener leaked forever.
   */
  attachPageNavigation(container: HTMLElement): void {
    // Idempotent per container (TabHost re-enters the teletext tab): a
    // second attach must not double-drive navigation.
    if (this.attached.some((entry) => entry.container === container)) return
    const keydown = (e: KeyboardEvent) => { this.handleKeyEvent(e) }
    const pointerdown = (e: PointerEvent) => { this.pointerFromEvent(e, 'down') }
    const pointerup = (e: PointerEvent) => { this.pointerFromEvent(e, 'up') }
    const pointermove = (e: PointerEvent) => { this.pointerFromEvent(e, 'move') }
    if (!container.getAttribute('tabindex')) {
      container.setAttribute('tabindex', '0')
    }
    container.addEventListener('keydown', keydown)
    container.addEventListener('pointerdown', pointerdown)
    container.addEventListener('pointerup', pointerup)
    container.addEventListener('pointermove', pointermove)
    this.attached.push({ container, keydown, pointerdown, pointerup, pointermove })
  }

  /** Handle one keyboard event through the canonical bindings. Returns true when handled. */
  handleKeyEvent(event: { key: string; ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean; preventDefault?: () => void }): boolean {
    const pd = () => event.preventDefault?.()
    // Graphics mode owns the keyboard (F2 S4): tool shortcuts, colour
    // selection, and canonical undo/redo/copy/cut/paste actions. Ctrl chords
    // resolve through actionFromKey below; plain keys switch tools here.
    if (this.mode === 'graphics') {
      const modified = Boolean(event.ctrlKey || event.metaKey)
      if (!modified) {
        const toolKeys: Record<string, TeletextGraphicsTool> = {
          p: 'paint', e: 'erase', l: 'line', r: 'rectangle', f: 'fill', s: 'stamp', v: 'select',
        }
        const tool = toolKeys[event.key.toLowerCase()]
        if (tool) { pd(); this.setGraphicsTool(tool); return true }
        const colour = /^[0-7]$/.test(event.key) ? Number(event.key) : null
        if (colour !== null) { pd(); this.setGraphicsColour(colour); return true }
        if (event.key === 'Escape') { pd(); this.exitGraphicsMode(); return true }
      } else {
        const action = actionFromKey({ key: event.key, ctrlKey: event.ctrlKey, metaKey: event.metaKey, shiftKey: event.shiftKey }, 'keyboard')
        if (action) {
          if (action.action.type === 'undo') { pd(); return this.undoGraphics() }
          if (action.action.type === 'redo') { pd(); return this.redoGraphics() }
          if (action.action.type === 'copy') { pd(); return this.copyGraphics() }
          if (action.action.type === 'cut') { pd(); return this.cutGraphics() }
          if (action.action.type === 'paste') { pd(); return this.pasteGraphics() }
        }
      }
      return false
    }
    // Legacy 'b'/'B' back shortcut (the help page documents it) precedes the
    // generic back action, which owns Escape/Backspace.
    if (event.key === 'b' || event.key === 'B') {
      pd()
      void this.goBack()
      return true
    }
    // 'R' retries a failed page (F2). Plain 'r' is not a digit, so the
    // bindings would drop it as non-navigation input — intercept both cases
    // only in the failed states, leaving healthy pages untouched.
    if ((event.key === 'r' || event.key === 'R') && !event.ctrlKey && !event.metaKey) {
      if (this.readerState.status === 'error' || this.readerState.status === 'offline') {
        pd()
        void this.retryCurrentPage()
        return true
      }
      return false
    }
    // HOLD (Sprint E close-out): `H`/`h` toggles subpage hold, like the
    // `B`/`R` precedents above — no new GridAction type. Only intercepted
    // on a paged page, so letter input elsewhere stays untouched.
    if ((event.key === 'h' || event.key === 'H') && !event.ctrlKey && !event.metaKey && this.currentSubpageTotal() > 1) {
      pd()
      this.toggleSubpageHold()
      return true
    }
    // PageDown/PageUp on a paged page step subpages here (widget-local
    // routing); the global bindings keep page deltas for Grid/Pixel/Layer.
    if ((event.key === 'PageDown' || event.key === 'PageUp') && !event.ctrlKey && !event.metaKey && this.currentSubpageTotal() > 1) {
      pd()
      return this.stepSubpage(event.key === 'PageDown' ? 1 : -1)
    }
    const action = actionFromKey({ key: event.key, ctrlKey: event.ctrlKey, metaKey: event.metaKey, shiftKey: event.shiftKey }, 'keypad')
    if (!action) return false
    return this.applyGridAction(action, () => pd())
  }

  /** Handle a synthetic controller button through the canonical adapter (F1 exit criterion). */
  handleControllerButton(button: string): boolean {
    const action = actionFromControllerButton(button)
    return action ? this.applyGridAction(action) : false
  }

  /** Handle a lattice-space pointer/touch/pen activation (F1). */
  handlePoint(x: number, y: number, source: 'pointer' | 'touch' | 'pen' = 'pointer'): boolean {
    const regions = this.buildReaderRegions()
    const region = hitTestGridRegions(regions, { x, y }, source === 'touch' ? 1 : 0)
    if (!region) return false
    this.focusedRegionId = region.id // hover focus
    this.flashPressed(region.id)
    const action = actionFromPoint(regions, x, y, source)
    const handled = action ? this.applyGridAction(action) : false
    if (handled) this.flashPressed(region.id)
    return handled
  }

  /** Handle a swipe delta in cells (F1): horizontal turns the page. */
  handleSwipe(dx: number, dy: number): boolean {
    const action = actionFromSwipe(dx, dy)
    return action ? this.applyGridAction(action) : false
  }

  /** Apply a semantic action: the single dispatch owner for every channel. */
  applyGridAction(event: GridActionEvent, preventDefault?: () => void): boolean {
    const { action } = event
    if (action.type === 'move') {
      const next = moveGridRegionFocus(this.buildReaderRegions(), this.focusedRegionId, action.direction)
      if (!next) return false
      this.focusedRegionId = next.id
      this.syncFocusOverlay()
      preventDefault?.()
      this.announceFocusedRegion()
      return true
    }
    if (action.type === 'activate') {
      const regions = this.buildReaderRegions()
      const region = regions.find((r) => r.id === this.focusedRegionId) ?? regions[0]
      if (!region) return false
      preventDefault?.()
      this.flashPressed(region.id)
      // Resolve against the focused region's own action through the same
      // dispatcher, so Enter/primary behaves exactly like a pointer hit.
      const handled = this.dispatchAndNavigate(gridAction({ ...region.action }, event.source, 'activate-region'))
      if (handled) this.flashPressed(region.id)
      return handled
    }
    if (action.type === 'back') {
      // Escape/Backspace: clear a pending entry first; otherwise step the
      // single reader history; with nothing left, hand back to the host.
      preventDefault?.()
      if (this.readerState.entry) {
        this.cancelEntryTimer()
        this.readerState = clearTeletextEntry(this.readerState)
        this.syncStatus()
        return true
      }
      void this.goBack()
      return true
    }
    if (action.type === 'input') {
      // Digits feed the keypad entry below; other typed text is the host
      // page's business, not teletext navigation.
      if (!/^\d$/.test(action.text)) return false
      preventDefault?.()
      this.handleNumberKey(action.text)
      return true
    }
    if (action.type === 'pan') return false // vertical swipe: no reader meaning
    // page / fasttext / subpage from a region hit, a swipe page-turn, or an
    // activate resolved above: the canonical dispatcher owns the transition.
    preventDefault?.()
    return this.dispatchAndNavigate(event)
  }

  private dispatchContext(): { fasttext: { page: number }[]; subpages: number } {
    if (this.readerMode()) {
      return {
        fasttext: TELETEXT_FASTEXT.map((link) => ({ page: link.page })),
        subpages: this.readerPage?.subpages ?? 1,
      }
    }
    const page = this.surface.getCurrentPage()
    return {
      fasttext: page?.fasttext ?? [],
      subpages: page?.subpage !== undefined && page.subpage > 0 ? page.subpage : 1,
    }
  }

  /** Run the canonical dispatcher; navigate the surface when the page moved. */
  private dispatchAndNavigate(event: GridActionEvent): boolean {
    const before = this.readerState.page
    this.readerState = dispatchTeletextAction(this.readerState, event, this.dispatchContext())
    if (this.readerState.page !== before) {
      void this.navigateToPage(this.readerState.page)
      return true
    }
    // Same page: a subpage step or a no-op target — still handled, so the
    // key must not fall through to host defaults. A manual subpage step
    // re-renders (announceSubpage) and resets the rotation timer via
    // renderReaderPage -> scheduleSubpageRotation.
    if (event.action.type === 'subpage') {
      this.syncStatus()
      this.announceSubpage()
      // Surface mode has nothing to re-render; reset/cancel explicitly.
      if (!this.readerMode()) this.cancelSubpageTimer()
    }
    return event.action.type === 'subpage' || event.action.type === 'page' || event.action.type === 'fasttext'
  }

  /**
   * Subpage step (F2 S3): re-render the current reader page at the new
   * subpage and announce `n/total`. Surface-mode pages have no subpage
   * bodies to re-render, so only the status announcement applies there.
   */
  private announceSubpage(): void {
    if (this.readerMode()) {
      const ok = this.renderReaderPage()
      if (ok) {
        this.readerState = setTeletextStatus(this.readerState, 'ready')
      }
    }
    this.syncStatus()
  }

  /** Manual subpage step through the canonical action (timer reset inside). */
  stepSubpage(delta: number): boolean {
    return this.applyGridAction(gridAction({ type: 'subpage', delta }, 'keyboard', 'keydown'))
  }

  /** Regions for the page currently shown (canonical reader or surface). */
  private buildReaderRegions(): GridRegion[] {
    if (this.readerMode()) {
      if (!this.readerPage) return []
      // The canonical renderer writes body lines from row 6; region rows must
      // match the rendered rows exactly (F2 S2).
      return teletextReaderRegions(
        this.readerPage.lines, this.surface.cols, this.surface.rows,
        TELETEXT_FASTEXT, { linkStartRow: 6, linkStartLine: 0 },
      )
    }
    const page = this.surface.getCurrentPage()
    if (!page) return []
    const ownHeader = page.flags?.ownHeader === true
    return teletextReaderRegions(page.content, this.surface.cols, this.surface.rows, page.fasttext, {
      linkStartRow: ownHeader ? 0 : 2,
      linkStartLine: ownHeader ? 0 : 1,
    })
  }

  private announceFocusedRegion(): void {
    if (!this.statusEl || !this.focusedRegionId) return
    const region = this.buildReaderRegions().find((r) => r.id === this.focusedRegionId)
    if (region) this.statusEl.textContent = regionAccessibleName(region.label)
  }

  private cancelEntryTimer(): void {
    if (this.numberBufferTimer) {
      clearTimeout(this.numberBufferTimer)
      this.numberBufferTimer = null
    }
  }

  /**
   * Keypad entry (F2 S1): digits accumulate in the canonical reader state
   * (`enterTeletextDigit`), the pending `P2··` label is announced live, and
   * only the 1.5s timeout stays widget-local. A completed valid entry
   * navigates; an invalid one clears silently. A lone digit held past the
   * timeout keeps the legacy press-and-hold FASTEXT meaning.
   */
  private handleNumberKey(digit: string): void {
    this.cancelEntryTimer()
    // Surface mode shows the pending label too (S3): re-render the current
    // surface grid through the same clone-based overlay path.
    const refreshPendingEntry = (): void => {
      if (!this.readerMode() && this.surface.getCurrentPage()) {
        this.viewport.render(bufferToGrid(this.withStatusOverlay(gridToBuffer(this.surface.getGrid()))))
      } else if (this.readerMode() && this.readerBuffer) {
        this.renderReaderBuffer(this.readerBuffer)
      }
    }
    const { state, requestedPage } = enterTeletextDigit(this.readerState, digit)
    if (requestedPage !== null) {
      // Completed entry: validity (100–899) already applied by the state.
      // Route through navigateToPage so the history push happens exactly once.
      this.readerState = state
      void this.navigateToPage(requestedPage)
      return
    }
    this.readerState = state
    // enterTeletextDigit drops non-digits; digits always land in `entry`.
    this.syncStatus()
    refreshPendingEntry()
    if (!this.readerState.entry) {
      // Invalid three-digit entry (e.g. 000/999): state cleared it.
      return
    }
    this.numberBufferTimer = setTimeout(() => {
      this.numberBufferTimer = null
      const entry = this.readerState.entry
      this.readerState = clearTeletextEntry(this.readerState)
      this.syncStatus()
      refreshPendingEntry()
      if (!entry) return
      const page = parseInt(entry, 10)
      if (entry.length === 1 && page >= 0 && page <= 9) {
        const current = this.surface.getCurrentPage()
        const link = current?.fasttext?.[page - 1]
        if (link && isTeletextPage(link.page)) {
          void this.navigateToPage(link.page)
        }
      }
      // Shorter entries (2 digits) time out without navigating — Ceefax
      // waits for the third digit; the pending label has cleared above.
    }, 1500)
  }

  render(grid?: Grid): void {
    if (grid) { this.viewport.render(grid); return }
    if (this.readerMode()) {
      if (!this.refreshReaderPage()) this.viewport.render(this.surface.getGrid())
      return
    }
    this.viewport.render(this.surface.getGrid())
  }

  update(grid?: Grid): void {
    if (grid) { this.viewport.update(grid); return }
    if (this.readerMode()) {
      if (!this.refreshReaderPage()) this.viewport.update(this.surface.getGrid())
      return
    }
    this.viewport.update(this.surface.getGrid())
  }

  updateCell(x: number, y: number, cell: Cell): void {
    this.viewport.updateCell(x, y, cell)
  }

  /** Cell -> 2x3 dot-space point for graphics authoring (S4). */
  private cellToDot(cell: { x: number; y: number }): MosaicPoint {
    return { x: cell.x * 2, y: cell.y * 3 }
  }

  /** Map a DOM pointer event to a lattice point and route it (F1). */
  private pointerFromEvent(e: PointerEvent, phase: 'down' | 'move' | 'up'): void {
    const cell = this.cellFromPointerEvent(e)
    if (!cell) return
    if (this.mode === 'graphics') {
      this.graphicsPointer(this.cellToDot(cell), phase)
      return
    }
    if (phase === 'move') return
    const lattice = this.cellToLattice(cell)
    if (phase === 'down') {
      this.swipeStart = lattice
      // Hover focus: pressing on a region focuses it before activation.
      const region = hitTestGridRegions(
        this.buildReaderRegions(),
        lattice,
        e.pointerType === 'touch' ? 1 : 0,
      )
      if (region) this.focusedRegionId = region.id
      return
    }
    const start = this.swipeStart
    this.swipeStart = null
    if (!start) return
    // Swipe deltas are measured in cells; the lattice is 3×5 dots per cell.
    const dxCells = (lattice.x - start.x) / 3
    const dyCells = (lattice.y - start.y) / 5
    if (Math.max(Math.abs(dxCells), Math.abs(dyCells)) >= 1 && Math.abs(dxCells) >= Math.abs(dyCells)) {
      this.handleSwipe(dxCells, dyCells)
      return
    }
    const source = e.pointerType === 'touch' ? 'touch' : e.pointerType === 'pen' ? 'pen' : 'pointer'
    this.handlePoint(lattice.x, lattice.y, source)
  }

  private cellFromPointerEvent(e: PointerEvent): { x: number; y: number } | null {
    const canvas = this.viewport as unknown as {
      pointToCell?: (px: number, py: number) => { x: number; y: number } | null
      getElement?: () => { getBoundingClientRect?: () => { left: number; top: number } } | null
    }
    if (typeof canvas.pointToCell !== 'function') return null
    const rect = canvas.getElement?.()?.getBoundingClientRect?.()
    return canvas.pointToCell(e.clientX - (rect?.left ?? 0), e.clientY - (rect?.top ?? 0))
  }

  private cellToLattice(cell: { x: number; y: number }): { x: number; y: number } {
    // readingCellRect lays cells on the TALL_CELL lattice (3×5 dots): cell
    // (col,row) starts at (col*3, row*5); centre the tap inside the cell.
    return { x: cell.x * 3 + 1, y: cell.y * 5 + 2 }
  }

  // ── Graphics authoring mode (F2 S4) ────────────────────────────────
  // Operates on a GridBuffer copy of the current page; the canonical
  // reader buffer / surface grid are never mutated until a stroke commits.
  // Snapshot undo stack lives in the widget for pass 1 (plan S4).

  getMode(): 'reader' | 'graphics' { return this.mode }

  private currentGraphicsSource(): GridBuffer | null {
    if (this.readerMode()) return this.readerBuffer ? cloneBuffer(this.readerBuffer) : null
    return gridToBuffer(this.surface.getGrid())
  }

  /** Enter graphics mode: snapshot the current page and show the panel. */
  enterGraphicsMode(): void {
    if (this.mode === 'graphics') return
    const source = this.currentGraphicsSource()
    if (!source) return
    this.cancelSubpageTimer()
    this.mode = 'graphics'
    this.graphicsBuffer = source
    this.graphicsUndo = []
    this.graphicsRedo = []
    this.strokeStartBuffer = null
    this.dragStart = null
    this.selectionRect = null
    this.viewport.render(bufferToGrid(source))
    this.syncGraphicsPanel()
    if (this.statusEl) this.statusEl.textContent = 'Teletext graphics mode. Paint, line, rectangle, fill, stamp or select a dot region.'
  }

  /** Leave graphics mode, re-rendering the reader/surface page. */
  exitGraphicsMode(): void {
    if (this.mode !== 'graphics') return
    this.mode = 'reader'
    this.graphicsBuffer = null
    this.strokeStartBuffer = null
    this.dragStart = null
    this.selectionRect = null
    if (this.graphicsPanel) this.graphicsPanel.style.display = 'none'
    if (this.readerMode()) this.refreshReaderPage()
    else this.viewport.render(this.surface.getGrid())
    this.syncStatus()
    // refreshReaderPage re-arms rotation (schedule inside renderReaderPage).
  }

  setGraphicsMode(graphics: boolean): void {
    if (graphics) this.enterGraphicsMode(); else this.exitGraphicsMode()
  }

  toggleGraphicsMode(): void {
    if (this.mode === 'graphics') this.exitGraphicsMode(); else this.enterGraphicsMode()
  }

  setGraphicsTool(tool: TeletextGraphicsTool): void { this.graphicsTool = tool; this.syncGraphicsPanel() }
  getGraphicsTool(): TeletextGraphicsTool { return this.graphicsTool }
  setGraphicsColour(colour: number): void {
    this.graphicsColour = Math.max(0, Math.min(7, Math.round(colour)))
    this.syncGraphicsPanel()
  }
  getGraphicsColour(): number { return this.graphicsColour }
  setGraphicsStamp(id: string): void { this.graphicsStampId = id; this.syncGraphicsPanel() }
  getGraphicsStampId(): string { return this.graphicsStampId }

  getGraphicsBuffer(): GridBuffer | null {
    return this.graphicsBuffer ? cloneBuffer(this.graphicsBuffer) : null
  }
  getSelectionRect(): MosaicRect | null {
    return this.selectionRect ? { ...this.selectionRect } : null
  }
  getCustomStamps(): NamedMosaicStamp[] { return [...this.customStamps] }
  canUndoGraphics(): boolean { return this.graphicsUndo.length > 0 }
  canRedoGraphics(): boolean { return this.graphicsRedo.length > 0 }

  /** Attach (or create) the collapsible in-viewport graphics panel. */
  attachGraphicsPanel(container: HTMLElement): HTMLElement {
    if (this.graphicsPanel && this.graphicsPanel.parentElement === container) return this.graphicsPanel
    const panel = document.createElement('div')
    panel.setAttribute('data-teletext-graphics-panel', 'true')
    panel.style.position = 'absolute'
    panel.style.top = '8px'
    panel.style.right = '8px'
    panel.style.zIndex = '5'
    panel.style.background = 'rgba(0,0,0,0.82)'
    panel.style.color = '#fff'
    panel.style.padding = '8px'
    panel.style.maxWidth = '240px'
    panel.style.maxHeight = 'calc(100% - 16px)'
    panel.style.overflowY = 'auto'
    panel.style.display = this.mode === 'graphics' ? 'block' : 'none'
    container.appendChild(panel)
    this.graphicsPanel = panel
    this.syncGraphicsPanel()
    return panel
  }

  private syncGraphicsPanel(): void {
    const panel = this.graphicsPanel
    if (!panel) return
    panel.style.display = this.mode === 'graphics' ? 'block' : 'none'
    if (this.mode !== 'graphics') return
    const mkButton = (label: string, active: boolean, onClick: () => void): HTMLButtonElement => {
      const btn = document.createElement('button')
      btn.textContent = label
      btn.style.margin = '2px'
      btn.style.fontWeight = active ? 'bold' : 'normal'
      btn.setAttribute('aria-pressed', active ? 'true' : 'false')
      btn.addEventListener('click', onClick)
      return btn
    }
    const group = (title: string): HTMLDivElement => {
      const div = document.createElement('div')
      div.setAttribute('data-group', title)
      const head = document.createElement('div')
      head.textContent = title
      head.style.fontWeight = 'bold'
      head.style.marginTop = '6px'
      div.appendChild(head)
      return div
    }
    panel.replaceChildren()
    const tools = group('Tool')
    for (const tool of ['paint', 'erase', 'line', 'rectangle', 'fill', 'stamp', 'select'] as TeletextGraphicsTool[]) {
      tools.appendChild(mkButton(tool, this.graphicsTool === tool, () => this.setGraphicsTool(tool)))
    }
    panel.appendChild(tools)
    const ink = group('Ink')
    for (let colour = 0; colour <= 7; colour++) {
      ink.appendChild(mkButton(String(colour), this.graphicsColour === colour, () => this.setGraphicsColour(colour)))
    }
    panel.appendChild(ink)
    const edit = group('Edit')
    edit.appendChild(mkButton('Clear', false, () => this.clearGraphics()))
    edit.appendChild(mkButton('Undo', false, () => this.undoGraphics()))
    edit.appendChild(mkButton('Redo', false, () => this.redoGraphics()))
    edit.appendChild(mkButton('Copy', false, () => this.copyGraphics()))
    edit.appendChild(mkButton('Cut', false, () => this.cutGraphics()))
    edit.appendChild(mkButton('Paste', false, () => this.pasteGraphics()))
    edit.appendChild(mkButton('Save stamp', false, () => this.saveSelectionAsStamp()))
    edit.appendChild(mkButton('Reader', false, () => this.exitGraphicsMode()))
    panel.appendChild(edit)
    const stamps = group('Stamps')
    for (const stamp of [...BUILTIN_MOSAIC_STAMPS, ...this.customStamps]) {
      stamps.appendChild(mkButton(stamp.label, this.graphicsTool === 'stamp' && this.graphicsStampId === stamp.id, () => {
        this.setGraphicsStamp(stamp.id)
        this.setGraphicsTool('stamp')
      }))
    }
    panel.appendChild(stamps)
  }

  private paintOpts(): { colour: number; erase?: boolean } {
    return this.graphicsTool === 'erase'
      ? { colour: this.graphicsColour, erase: true }
      : { colour: this.graphicsColour }
  }

  private renderGraphics(buffer: GridBuffer): void {
    this.viewport.render(bufferToGrid(buffer))
    const vp = this.viewport as unknown as {
      setPressedRect?: (r: { x: number; y: number; width: number; height: number } | null) => void
    }
    if (this.selectionRect) {
      const r = this.selectionRect
      vp.setPressedRect?.({ x: r.x, y: r.y, width: r.width, height: r.height })
    } else {
      vp.setPressedRect?.(null)
    }
  }

  private commitTransaction(next: GridBuffer): void {
    if (!this.graphicsBuffer) return
    this.graphicsUndo.push(cloneBuffer(this.graphicsBuffer))
    if (this.graphicsUndo.length > 100) this.graphicsUndo.shift()
    this.graphicsRedo = []
    this.graphicsBuffer = cloneBuffer(next)
    this.renderGraphics(this.graphicsBuffer)
    this.syncGraphicsPanel()
  }

  private resolveStamp(): MosaicStamp | null {
    if (this.clipboardStamp && this.graphicsTool === 'stamp' && this.graphicsStampId === 'clipboard') {
      return this.clipboardStamp
    }
    return findMosaicStamp(this.graphicsStampId)
      ?? this.customStamps.find((s) => s.id === this.graphicsStampId)
      ?? BUILTIN_MOSAIC_STAMPS[0] ?? null
  }

  /** One pointer/touch/pen step in graphics mode (dot space). */
  graphicsPointer(point: MosaicPoint, phase: 'down' | 'move' | 'up'): boolean {
    if (this.mode !== 'graphics' || !this.graphicsBuffer) return false
    if (phase === 'down') {
      this.graphicsPointerActive = true
      this.strokeStartBuffer = cloneBuffer(this.graphicsBuffer)
      this.dragStart = { ...point }
      this.dragMoved = false
      this.pasteOrigin = { ...point }
      // Preview-only on press: paint the temp preview, never the committed
      // buffer — the up-phase rebuilds from strokeStartBuffer.
      const preview = cloneBuffer(this.graphicsBuffer)
      if (this.graphicsTool === 'fill') {
        fillMosaicRegion(preview, point, this.paintOpts())
        this.renderGraphics(preview)
      } else if (this.graphicsTool === 'paint' || this.graphicsTool === 'erase') {
        paintMosaicDot(preview, point.x, point.y, this.paintOpts())
        this.renderGraphics(preview)
      } else if (this.graphicsTool === 'stamp') {
        const stamp = this.resolveStamp()
        if (stamp) stampMosaic(preview, point, stamp, this.paintOpts())
        this.renderGraphics(preview)
      }
      return true
    }
    if (phase === 'move') {
      if (!this.graphicsPointerActive || !this.strokeStartBuffer || !this.dragStart) return false
      this.dragMoved = true
      const preview = cloneBuffer(this.strokeStartBuffer)
      if (this.graphicsTool === 'paint' || this.graphicsTool === 'erase') {
        drawMosaicLine(preview, this.dragStart, point, this.paintOpts())
        paintMosaicDot(preview, point.x, point.y, this.paintOpts())
      } else if (this.graphicsTool === 'line') {
        drawMosaicLine(preview, this.dragStart, point, this.paintOpts())
      } else if (this.graphicsTool === 'rectangle') {
        drawMosaicRectangle(preview, this.dragStart, point, this.paintOpts())
      } else if (this.graphicsTool === 'select') {
        const r = mosaicRect(this.dragStart, point)
        const vp = this.viewport as unknown as {
          setPressedRect?: (rect: { x: number; y: number; width: number; height: number } | null) => void
        }
        vp.setPressedRect?.({ x: r.x, y: r.y, width: r.width, height: r.height })
        return true
      }
      this.renderGraphics(preview)
      return true
    }
    if (!this.graphicsPointerActive) return false
    this.graphicsPointerActive = false
    const start = this.strokeStartBuffer
    const dragStart = this.dragStart
    this.strokeStartBuffer = null
    this.dragStart = null
    if (!start || !dragStart || !this.graphicsBuffer) return false
    if (this.graphicsTool === 'select') {
      this.selectionRect = mosaicRect(dragStart, point)
      this.renderGraphics(this.graphicsBuffer)
      this.syncGraphicsPanel()
      return true
    }
    if (this.graphicsTool === 'line' || this.graphicsTool === 'rectangle' || this.graphicsTool === 'paint' || this.graphicsTool === 'erase') {
      const preview = cloneBuffer(start)
      if (this.graphicsTool === 'line') drawMosaicLine(preview, dragStart, point, this.paintOpts())
      else if (this.graphicsTool === 'rectangle') drawMosaicRectangle(preview, dragStart, point, this.paintOpts())
      else {
        drawMosaicLine(preview, dragStart, point, this.paintOpts())
        paintMosaicDot(preview, point.x, point.y, this.paintOpts())
      }
      this.graphicsUndo.push(cloneBuffer(start))
      if (this.graphicsUndo.length > 100) this.graphicsUndo.shift()
      this.graphicsRedo = []
      this.graphicsBuffer = preview
      this.renderGraphics(preview)
      this.syncGraphicsPanel()
      return true
    }
    // fill / stamp: rebuild the press action on the pre-stroke copy, commit once.
    const preview = cloneBuffer(start)
    if (this.graphicsTool === 'fill') {
      fillMosaicRegion(preview, dragStart, this.paintOpts())
    } else if (this.graphicsTool === 'stamp') {
      const stamp = this.resolveStamp()
      if (stamp) stampMosaic(preview, dragStart, stamp, this.paintOpts())
    }
    this.graphicsUndo.push(cloneBuffer(start))
    if (this.graphicsUndo.length > 100) this.graphicsUndo.shift()
    this.graphicsRedo = []
    this.graphicsBuffer = preview
    this.renderGraphics(preview)
    this.syncGraphicsPanel()
    return true
  }

  /** Direct dot-space stroke seam for tests/hosts (same transaction rules). */
  graphicsStroke(from: MosaicPoint, to: MosaicPoint): boolean {
    return this.graphicsPointer(from, 'down') && this.graphicsPointer(to, 'up')
  }

  clearGraphics(): void {
    if (this.mode !== 'graphics' || !this.graphicsBuffer) return
    const next = cloneBuffer(this.graphicsBuffer)
    const rect: MosaicRect = {
      x: 0, y: 0,
      width: (next[0]?.length ?? 0) * 2,
      height: next.length * 3,
    }
    clearMosaicRect(next, rect, this.graphicsColour)
    this.commitTransaction(next)
  }

  undoGraphics(): boolean {
    if (this.mode !== 'graphics' || !this.graphicsBuffer || !this.graphicsUndo.length) return false
    this.graphicsRedo.push(cloneBuffer(this.graphicsBuffer))
    this.graphicsBuffer = this.graphicsUndo.pop()!
    this.renderGraphics(this.graphicsBuffer)
    this.syncGraphicsPanel()
    return true
  }

  redoGraphics(): boolean {
    if (this.mode !== 'graphics' || !this.graphicsBuffer || !this.graphicsRedo.length) return false
    this.graphicsUndo.push(cloneBuffer(this.graphicsBuffer))
    this.graphicsBuffer = this.graphicsRedo.pop()!
    this.renderGraphics(this.graphicsBuffer)
    this.syncGraphicsPanel()
    return true
  }

  copyGraphics(): boolean {
    if (this.mode !== 'graphics' || !this.graphicsBuffer || !this.selectionRect) return false
    this.clipboardStamp = extractMosaicStamp(this.graphicsBuffer, this.selectionRect)
    this.graphicsStampId = 'clipboard'
    this.syncGraphicsPanel()
    return true
  }

  cutGraphics(): boolean {
    if (this.mode !== 'graphics' || !this.graphicsBuffer || !this.selectionRect) return false
    const rect = { ...this.selectionRect }
    this.clipboardStamp = extractMosaicStamp(this.graphicsBuffer, rect)
    this.graphicsStampId = 'clipboard'
    const next = cloneBuffer(this.graphicsBuffer)
    clearMosaicRect(next, rect, this.graphicsColour)
    this.selectionRect = rect
    this.commitTransaction(next)
    return true
  }

  pasteGraphics(at?: MosaicPoint): boolean {
    if (this.mode !== 'graphics' || !this.graphicsBuffer || !this.clipboardStamp) return false
    const origin = at ?? this.pasteOrigin
    const next = cloneBuffer(this.graphicsBuffer)
    stampMosaic(next, origin, this.clipboardStamp, { colour: this.graphicsColour })
    this.commitTransaction(next)
    return true
  }

  /** Save the current selection as a named custom stamp (paste-as-stamp seam). */
  saveSelectionAsStamp(id?: string, label?: string): NamedMosaicStamp | null {
    if (this.mode !== 'graphics' || !this.graphicsBuffer || !this.selectionRect) return null
    const stamp = extractMosaicStamp(this.graphicsBuffer, this.selectionRect)
    const named = nameMosaicStamp(stamp, id ?? `custom-${this.customStamps.length + 1}`, label ?? 'Custom')
    this.customStamps.push(named)
    this.graphicsStampId = named.id
    this.syncGraphicsPanel()
    return named
  }

  /**
   * Image -> mosaic seam (S4): an ImageData-like RGBA source downsamples
   * into a full-canvas stamp applied as one undoable transaction.
   * File-picker UX is deferred; hosts pass decoded pixels in.
   */
  setImageStamp(image: RgbaImage): boolean {
    if (this.mode !== 'graphics' || !this.graphicsBuffer) return false
    const cols = this.graphicsBuffer[0]?.length ?? 0
    const rows = this.graphicsBuffer.length
    const stamp = imageToMosaicStamp(image, { width: cols * 2, height: rows * 3 })
    const next = cloneBuffer(this.graphicsBuffer)
    stampMosaic(next, { x: 0, y: 0 }, stamp, { colour: this.graphicsColour })
    this.commitTransaction(next)
    return true
  }

  destroy(): void {
    this.cancelEntryTimer()
    this.cancelSubpageTimer()
    if (this.pressedTimer) { clearTimeout(this.pressedTimer); this.pressedTimer = null }
    for (const { container, keydown, pointerdown, pointerup, pointermove } of this.attached) {
      container.removeEventListener('keydown', keydown)
      container.removeEventListener('pointerdown', pointerdown)
      container.removeEventListener('pointerup', pointerup)
      if (pointermove) container.removeEventListener('pointermove', pointermove)
    }
    this.attached = []
    if (this.connectivityAttached) {
      const target = globalThis as unknown as {
        removeEventListener?: (type: string, fn: () => void) => void
      }
      target.removeEventListener?.('online', this.onConnectivityChange)
      target.removeEventListener?.('offline', this.onConnectivityChange)
      this.connectivityAttached = false
    }
    this.swipeStart = null
    this.viewport.destroy()
  }
}