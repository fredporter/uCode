import type { Cell, Grid, GridBuffer } from '@udos/gridcore'
import { cloneBuffer, createGrid, gridToBuffer } from '@udos/gridcore'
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
   * P300–P310 for courses. An artwork is 80 columns wide, so a mounted edition
   * opens the surface at 80 columns whatever the viewport width is.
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
}

interface AttachedNavigation {
  container: HTMLElement
  keydown: (e: KeyboardEvent) => void
  pointerdown: (e: PointerEvent) => void
  pointerup: (e: PointerEvent) => void
}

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

    const artEdition = Boolean(options.afterHours?.length || options.afterHoursUrl)
    const profile = options.profile ?? DEFAULT_TELETEXT_PROFILE
    const geometry = teletextGeometry(profile)
    this.surface = options.surface ?? new TeletextSurface({
      profile: artEdition ? 'wide' : profile,
      // An After Hours artwork is 80 columns wide; otherwise the sanctioned
      // profile sizes the surface (74×25 reading by default, 40×25 classic).
      cols: artEdition ? 80 : geometry.cols,
      rows: geometry.rows,
    })

    this.provider = options.provider ?? new TeletextPageProvider()
    this.onNavigateBack = options.onNavigateBack
    this.builderContextSource = options.builderContext ?? null
    this.isOnlineProbe = options.isOnline ?? null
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
    if (!container.getAttribute('tabindex')) {
      container.setAttribute('tabindex', '0')
    }
    container.addEventListener('keydown', keydown)
    container.addEventListener('pointerdown', pointerdown)
    container.addEventListener('pointerup', pointerup)
    this.attached.push({ container, keydown, pointerdown, pointerup })
  }

  /** Handle one keyboard event through the canonical bindings. Returns true when handled. */
  handleKeyEvent(event: { key: string; ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean; preventDefault?: () => void }): boolean {
    const pd = () => event.preventDefault?.()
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
    // key must not fall through to host defaults. Subpage rendering is
    // wired in S3; the state already advanced above.
    if (event.action.type === 'subpage') {
      this.syncStatus()
      this.announceSubpage()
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

  /** Map a DOM pointer event to a lattice point and route it (F1). */
  private pointerFromEvent(e: PointerEvent, phase: 'down' | 'up'): void {
    const cell = this.cellFromPointerEvent(e)
    if (!cell) return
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

  destroy(): void {
    this.cancelEntryTimer()
    if (this.pressedTimer) { clearTimeout(this.pressedTimer); this.pressedTimer = null }
    for (const { container, keydown, pointerdown, pointerup } of this.attached) {
      container.removeEventListener('keydown', keydown)
      container.removeEventListener('pointerdown', pointerdown)
      container.removeEventListener('pointerup', pointerup)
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