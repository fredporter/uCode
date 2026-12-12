import type { Cell, Grid } from '@udos/gridcore'
import {
  AfterHoursProvider,
  TeletextSurface,
  TeletextPageProvider,
  composePageLoaders,
  loadAfterHoursEdition,
  teletextGeometry,
  DEFAULT_TELETEXT_PROFILE,
  type AfterHoursEdition,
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
    await this.surface.navigateTo(pageNumber)
    if (this.statusEl) this.statusEl.textContent = teletextPageStatusText(pageNumber, 'ready')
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

  /** Attach number-key page navigation (0-9) to any HTMLElement */
  attachPageNavigation(container: HTMLElement): void {
    const handler = (e: KeyboardEvent) => {
      // Only handle number keys and escape when element is focused or document
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault()
        this.handleNumberKey(e.key)
      } else if (e.key === 'Escape') {
        e.preventDefault()
        this.onNavigateBack?.()
      } else if (e.key === 'Backspace' || e.key === 'b' || e.key === 'B') {
        e.preventDefault()
        this.surface.goBack().catch(() => {})
      }
    }

    // Make container focusable
    if (!container.getAttribute('tabindex')) {
      container.setAttribute('tabindex', '0')
    }
    container.addEventListener('keydown', handler)

    // Also listen on document for global number keys
    document.addEventListener('keydown', handler)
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

  destroy(): void {
    if (this.numberBufferTimer) {
      clearTimeout(this.numberBufferTimer)
    }
    this.viewport.destroy()
  }
}