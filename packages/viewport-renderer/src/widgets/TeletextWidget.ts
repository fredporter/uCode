import type { Cell, Grid } from '@udos/gridcore'
import {
  actionFromControllerButton,
  actionFromKey,
  actionFromPoint,
  actionFromSwipe,
  AfterHoursProvider,
  TeletextSurface,
  TeletextPageProvider,
  composePageLoaders,
  dispatchTeletextAction,
  gridAction,
  hitTestGridRegions,
  loadAfterHoursEdition,
  moveGridRegionFocus,
  regionAccessibleName,
  teletextGeometry,
  teletextReaderRegions,
  DEFAULT_TELETEXT_PROFILE,
  type AfterHoursEdition,
  type GridActionEvent,
  type GridRegion,
  createTeletextReaderState,
  isTeletextPage,
  liveStatusAttributes,
  resolveTeletextEntry,
  teletextPageStatusText,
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
  onNavigateBack?: () => void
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
  private numberBuffer: string = ''
  private numberBufferTimer: ReturnType<typeof setTimeout> | null = null
  /** Shared reader state: the validity/min/max rules for keypad entry. */
  private readerState: TeletextReaderState = createTeletextReaderState()
  private onNavigateBack?: () => void
  private statusEl: HTMLSpanElement | null = null
  /**
   * Sprint F1: every input channel (keyboard/keypad, pointer, touch/pen,
   * swipe, synthetic controller) resolves through `teletextReaderRegions`
   * and `dispatchTeletextAction` — the same vocabulary the canonical suite
   * proves — instead of a widget-local keydown re-implementation.
   */
  private focusedRegionId: string | null = null
  private swipeStart: { x: number; y: number } | null = null
  private attached: AttachedNavigation[] = []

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

    // Wire surface changes to viewport re-render
    this.surface.onDisplayChange(() => {
      this.viewport.render(this.surface.getGrid())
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

  isReducedMotion(): boolean {
    const v = this.viewport as unknown as { isReducedMotion?: () => boolean }
    return v.isReducedMotion?.() ?? false
  }

  /** Navigate to a specific page number */
  async navigateToPage(pageNumber: number): Promise<void> {
    this.numberBuffer = ''
    this.readerState = { ...this.readerState, page: pageNumber, entry: '' }
    await this.surface.navigateTo(pageNumber)
    if (this.statusEl) this.statusEl.textContent = teletextPageStatusText(pageNumber, 'ready')
    this.announceFocusedRegion()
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
      const current = this.surface.getCurrentPage()
      if (current) await this.surface.loadPage(current.page)
    } catch (error) {
      console.warn(`After Hours unavailable at ${url}: ${String(error)}`)
    }
  }

  /** Navigate back to previous page */
  async goBack(): Promise<void> {
    await this.surface.goBack()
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
  handleKeyEvent(event: { key: string; ctrlKey?: boolean; metaKey?: boolean; preventDefault?: () => void }): boolean {
    const pd = () => event.preventDefault?.()
    // Legacy 'b'/'B' back shortcut (the help page documents it) precedes the
    // generic back action, which owns Escape/Backspace.
    if (event.key === 'b' || event.key === 'B') {
      pd()
      void this.goBack()
      return true
    }
    const action = actionFromKey({ key: event.key, ctrlKey: event.ctrlKey, metaKey: event.metaKey }, 'keypad')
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
    const action = actionFromPoint(regions, x, y, source)
    return action ? this.applyGridAction(action) : false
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
      preventDefault?.()
      this.announceFocusedRegion()
      return true
    }
    if (action.type === 'activate') {
      const regions = this.buildReaderRegions()
      const region = regions.find((r) => r.id === this.focusedRegionId) ?? regions[0]
      if (!region) return false
      preventDefault?.()
      // Resolve against the focused region's own action through the same
      // dispatcher, so Enter/primary behaves exactly like a pointer hit.
      return this.dispatchAndNavigate(gridAction({ ...region.action }, event.source, 'activate-region'))
    }
    if (action.type === 'back') {
      // Escape/Backspace: clear a pending entry first (the dispatcher does
      // that when history is empty), then step the surface history, then —
      // with nothing left — hand back to the host.
      preventDefault?.()
      const before = this.readerState
      this.readerState = dispatchTeletextAction(this.readerState, event, this.dispatchContext())
      if (before.entry) return true
      void this.surface.goBack()
      if (before.history.length === 0) this.onNavigateBack?.()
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
    // key must not fall through to host defaults.
    return event.action.type === 'subpage' || event.action.type === 'page' || event.action.type === 'fasttext'
  }

  /** Regions for the page currently loaded on the surface. */
  private buildReaderRegions(): GridRegion[] {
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

  /** Handle number key input for page navigation */
  private handleNumberKey(digit: string): void {
    // Clear any previous timer
    if (this.numberBufferTimer) {
      clearTimeout(this.numberBufferTimer)
    }

    this.numberBuffer += digit

    // If we have 3 digits, navigate immediately. Validity (100–899) is the
    // reader state's rule (shared with the touch keypad); this widget only
    // owns the timing of the entry.
    if (this.numberBuffer.length >= 3) {
      const requested = resolveTeletextEntry(
        this.readerState,
        isTeletextPage(parseInt(this.numberBuffer, 10)) ? parseInt(this.numberBuffer, 10) : null,
      )
      this.numberBuffer = ''
      if (requested.page !== this.readerState.page && isTeletextPage(requested.page)) {
        this.readerState = requested
        this.navigateToPage(requested.page)
      }
      return
    }

    // Otherwise, wait 1.5s for more digits
    this.numberBufferTimer = setTimeout(() => {
      const page = parseInt(this.numberBuffer, 10)
      this.numberBuffer = ''
      if (page >= 100 && page <= 899) {
        this.readerState = resolveTeletextEntry(this.readerState, page)
        this.navigateToPage(page)
      } else if (page >= 0 && page <= 9) {
        // Single digit: press and hold FASTEXT style
        const currentPage = this.surface.getCurrentPage()
        if (currentPage?.fasttext && currentPage.fasttext[page - 1]) {
          this.navigateToPage(currentPage.fasttext[page - 1].page)
        }
      }
    }, 1500)
  }

  render(grid?: Grid): void {
    this.viewport.render(grid ?? this.surface.getGrid())
  }

  update(grid?: Grid): void {
    this.viewport.update(grid ?? this.surface.getGrid())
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
    if (this.numberBufferTimer) {
      clearTimeout(this.numberBufferTimer)
    }
    for (const { container, keydown, pointerdown, pointerup } of this.attached) {
      container.removeEventListener('keydown', keydown)
      container.removeEventListener('pointerdown', pointerdown)
      container.removeEventListener('pointerup', pointerup)
    }
    this.attached = []
    this.swipeStart = null
    this.viewport.destroy()
  }
}