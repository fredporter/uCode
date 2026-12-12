import type { GridAction, GridActionEvent } from '../interaction/actions'

export type TeletextReaderStatus =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'offline'
  | 'error'

export interface TeletextReaderState {
  page: number
  subpage: number
  history: number[]
  entry: string
  status: TeletextReaderStatus
  message: string | null
  /** Subpage hold (Sprint E close-out): when true, auto-rotation is frozen
   * on the current subpage until the user resumes. Optional so states
   * constructed before this field existed keep working (read as `false`);
   * `createTeletextReaderState` always sets it. Navigating to a new page
   * (`navigateTeletext`/`backTeletext`) clears hold — a new page rotates. */
  subpageHold?: boolean
}

export interface TeletextPageEntryResult {
  state: TeletextReaderState
  requestedPage: number | null
}

export const TELETEXT_MIN_PAGE = 100
export const TELETEXT_MAX_PAGE = 899

export function createTeletextReaderState(
  page = TELETEXT_MIN_PAGE,
): TeletextReaderState {
  return {
    page: clampTeletextPage(page),
    subpage: 0,
    history: [],
    entry: '',
    status: 'idle',
    message: null,
    subpageHold: false,
  }
}

export function isTeletextPage(page: number): boolean {
  return Number.isInteger(page) && page >= TELETEXT_MIN_PAGE && page <= TELETEXT_MAX_PAGE
}

export function clampTeletextPage(page: number): number {
  return Math.min(TELETEXT_MAX_PAGE, Math.max(TELETEXT_MIN_PAGE, Math.round(page)))
}

export function enterTeletextDigit(
  state: TeletextReaderState,
  digit: string,
): TeletextPageEntryResult {
  if (!/^\d$/.test(digit)) return { state, requestedPage: null }

  const entry = `${state.entry}${digit}`.slice(-3)
  if (entry.length < 3) {
    return { state: { ...state, entry }, requestedPage: null }
  }

  const requestedPage = Number(entry)
  return {
    state: { ...state, entry: '' },
    requestedPage: isTeletextPage(requestedPage) ? requestedPage : null,
  }
}

export function clearTeletextEntry(state: TeletextReaderState): TeletextReaderState {
  return state.entry ? { ...state, entry: '' } : state
}

export function navigateTeletext(
  state: TeletextReaderState,
  page: number,
): TeletextReaderState {
  if (!isTeletextPage(page) || page === state.page) {
    return clearTeletextEntry(state)
  }
  return {
    ...state,
    page,
    subpage: 0,
    subpageHold: false,
    entry: '',
    history: [...state.history, state.page],
  }
}

export function backTeletext(state: TeletextReaderState): TeletextReaderState {
  const page = state.history.at(-1)
  if (page === undefined) return clearTeletextEntry(state)
  return {
    ...state,
    page,
    subpage: 0,
    subpageHold: false,
    entry: '',
    history: state.history.slice(0, -1),
  }
}

export function stepTeletextSubpage(
  state: TeletextReaderState,
  delta: number,
  total: number,
): TeletextReaderState {
  if (total <= 1) return state.subpage === 0 ? state : { ...state, subpage: 0 }
  const subpage = (state.subpage + delta + total) % total
  return { ...state, subpage }
}

/** True when subpage auto-rotation is held (legacy states read as not held). */
export function isTeletextSubpageHeld(state: TeletextReaderState): boolean {
  return state.subpageHold === true
}

export function setTeletextSubpageHold(
  state: TeletextReaderState,
  held: boolean,
): TeletextReaderState {
  return isTeletextSubpageHeld(state) === held ? state : { ...state, subpageHold: held }
}

export function toggleTeletextSubpageHold(
  state: TeletextReaderState,
): TeletextReaderState {
  return setTeletextSubpageHold(state, !isTeletextSubpageHeld(state))
}

export function setTeletextStatus(
  state: TeletextReaderState,
  status: TeletextReaderStatus,
  message: string | null = null,
): TeletextReaderState {
  return { ...state, status, message }
}

/**
 * Retry is only meaningful from a failed state: `error`/`offline` move to
 * `loading` (the host then reloads the current page); every other status is
 * returned unchanged so a stray `R` keypress never reloads a healthy page.
 */
export function retryTeletext(state: TeletextReaderState): TeletextReaderState {
  if (state.status !== 'error' && state.status !== 'offline') return state
  return { ...state, status: 'loading', message: null }
}

/**
 * The one status sentence every host announces for the reader: page, status,
 * and — when the page is paged — the current subpage. A held paged page
 * carries `Held.` after its subpage count so the live region says rotation
 * is frozen (unholding is the `H` key, owned by the widget). Failed states
 * carry the retry guidance so the live region tells the user how to recover.
 */
export function teletextStatusText(
  state: TeletextReaderState,
  subpages = 1,
): string {
  const base = `Teletext page ${state.page}, ${state.status}.`
  const hold = subpages > 1 && isTeletextSubpageHeld(state) ? ' Held.' : ''
  const page = subpages > 1
    ? `${base} Subpage ${state.subpage + 1}/${subpages}.${hold}`
    : base
  if (state.status === 'error') {
    return `${page}${state.message ? ` ${state.message}` : ''} Press R to retry.`
  }
  if (state.status === 'offline') return `${page} Press R to retry.`
  return page
}

export function teletextEntryLabel(state: Pick<TeletextReaderState, 'entry'>): string {
  return state.entry ? `P${state.entry.padEnd(3, '\u00b7')}` : ''
}

// ── Action dispatch ───────────────────────────────────────────────
//
// One machine receives every activation channel — mouse, touch, pen,
// keyboard, keypad, and controller all produce the same
// `GridActionEvent`s. Resolving each action here (rather than in each host)
// is what keeps the channels from drifting: FASTEXT indices resolve against
// the page's own link list, `type:"input"` digits feed the keypad entry, and
// a page action that clears the entry behaves identically everywhere.

export interface TeletextDispatchContext {
  /** The current page's FASTEXT destinations, in stripe order. */
  fasttext: readonly { page: number }[]
  /** Total subpages on the current page (1 when the page is not paged). */
  subpages?: number
}

/** Apply one semantic action to the reader state. */
export function dispatchTeletextAction(
  state: TeletextReaderState,
  event: GridActionEvent,
  ctx: TeletextDispatchContext,
): TeletextReaderState {
  const { action } = event
  switch (action.type) {
    case 'page':
      if (action.page !== undefined) return navigateTeletext(state, action.page)
      if (action.delta !== undefined) {
        return navigateTeletext(state, clampTeletextPage(state.page + action.delta))
      }
      return state
    case 'fasttext': {
      const link = ctx.fasttext[action.index]
      return link ? navigateTeletext(state, link.page) : state
    }
    case 'input':
      return enterTeletextDigit(state, action.text).state
    case 'back':
      return backTeletext(state)
    case 'subpage':
      return stepTeletextSubpage(state, action.delta, ctx.subpages ?? 1)
    case 'activate':
      return state
    default:
      return state
  }
}

/**
 * Reduce a completed three-digit keypad entry to a navigation.
 * Hosts that own entry locally (the viewport widget) call this once the
 * entry resolves, so the validity rule is still the state's.
 */
export function resolveTeletextEntry(
  state: TeletextReaderState,
  requestedPage: number | null,
): TeletextReaderState {
  return requestedPage === null ? state : navigateTeletext(state, requestedPage)
}

/** The action a keypad key press produces (touch/mouse keypad parity). */
export function teletextKeypadAction(key: string): GridAction | null {
  if (/^\d$/.test(key)) return { type: 'input', text: key }
  if (key === 'backspace') return { type: 'back' }
  return null
}

