import { describe, expect, it } from 'vitest'

import {
  backTeletext,
  createTeletextReaderState,
  dispatchTeletextAction,
  enterTeletextDigit,
  isTeletextSubpageHeld,
  navigateTeletext,
  retryTeletext,
  setTeletextStatus,
  setTeletextSubpageHold,
  stepTeletextSubpage,
  teletextEntryLabel,
  teletextStatusText,
  toggleTeletextSubpageHold,
} from '../src/teletext/reader-state'
import { gridAction } from '../src/interaction/actions'

describe('teletext reader state', () => {
  it('shows partial keypad entry and requests a valid three-digit page', () => {
    let state = createTeletextReaderState()
    let result = enterTeletextDigit(state, '2')
    state = result.state
    expect(teletextEntryLabel(state)).toBe('P2\u00b7\u00b7')

    result = enterTeletextDigit(state, '5')
    result = enterTeletextDigit(result.state, '0')
    expect(result.requestedPage).toBe(250)
    expect(result.state.entry).toBe('')
  })

  it('rejects page zero without changing the current page', () => {
    let state = createTeletextReaderState(200)
    for (const digit of '000') state = enterTeletextDigit(state, digit).state
    expect(state.page).toBe(200)
    expect(state.entry).toBe('')
  })

  it('keeps reversible navigation history', () => {
    const moved = navigateTeletext(createTeletextReaderState(), 200)
    expect(moved.page).toBe(200)
    expect(backTeletext(moved).page).toBe(100)
  })

  it('resolves complete status vocabulary through the state machine', () => {
    for (const status of ['idle', 'loading', 'ready', 'offline', 'error'] as const) {
      expect(setTeletextStatus(createTeletextReaderState(), status).status).toBe(status)
    }
    const context = { fasttext: [{ page: 100 }, { page: 200 }] }
    expect(
      dispatchTeletextAction(
        createTeletextReaderState(101),
        gridAction({ type: 'fasttext', index: 9 }, 'touch', 'tap'),
        context,
      ).page,
    ).toBe(101)
  })

  it('retries only from error/offline and announces status with retry guidance', () => {
    const healthy = createTeletextReaderState()
    expect(retryTeletext(healthy)).toBe(healthy)
    const failed = setTeletextStatus(createTeletextReaderState(100), 'error', 'Failed to load page 100')
    const retried = retryTeletext(failed)
    expect(retried.status).toBe('loading')
    expect(retried.message).toBeNull()
    expect(retryTeletext(setTeletextStatus(failed, 'offline')).status).toBe('loading')
    expect(teletextStatusText(failed)).toBe(
      'Teletext page 100, error. Failed to load page 100 Press R to retry.',
    )
    expect(teletextStatusText(setTeletextStatus(failed, 'offline'))).toBe(
      'Teletext page 100, offline. Press R to retry.',
    )
    const paged = { ...createTeletextReaderState(250), subpage: 1 }
    expect(teletextStatusText(setTeletextStatus(paged, 'ready'), 3)).toBe(
      'Teletext page 250, ready. Subpage 2/3.',
    )
  })

  it('wraps manual and automatic subpage movement', () => {
    const state = { ...createTeletextReaderState(), subpage: 2 }
    expect(stepTeletextSubpage(state, 1, 3).subpage).toBe(0)
    expect(stepTeletextSubpage(state, -1, 3).subpage).toBe(1)
  })

  it('subpage hold toggles purely and defaults off (legacy states read unheld)', () => {
    const fresh = createTeletextReaderState(250)
    expect(fresh.subpageHold).toBe(false)
    expect(isTeletextSubpageHeld(fresh)).toBe(false)
    const held = setTeletextSubpageHold(fresh, true)
    expect(isTeletextSubpageHeld(held)).toBe(true)
    expect(held.subpageHold).toBe(true)
    // Idempotent set returns the same state (no spurious change).
    expect(setTeletextSubpageHold(held, true)).toBe(held)
    expect(isTeletextSubpageHeld(toggleTeletextSubpageHold(held))).toBe(false)
    // A pre-hold state literal without the field reads as not held.
    const legacy = { page: 250, subpage: 1, history: [], entry: '', status: 'ready' as const, message: null }
    expect(isTeletextSubpageHeld(legacy)).toBe(false)
    expect(isTeletextSubpageHeld(toggleTeletextSubpageHold(legacy))).toBe(true)
  })

  it('navigating to a new page clears hold; staying put keeps it', () => {
    const held = setTeletextSubpageHold(createTeletextReaderState(250), true)
    expect(isTeletextSubpageHeld(navigateTeletext(held, 300))).toBe(false)
    // Same-page navigate is a no-op path (entry clear only): hold survives.
    expect(isTeletextSubpageHeld(navigateTeletext(held, 250))).toBe(true)
    const withHistory = navigateTeletext(held, 300)
    const heldAgain = setTeletextSubpageHold(withHistory, true)
    expect(isTeletextSubpageHeld(backTeletext(heldAgain))).toBe(false)
    // A manual subpage step does NOT clear hold (the held screen still steps).
    expect(isTeletextSubpageHeld(stepTeletextSubpage(held, 1, 3))).toBe(true)
  })

  it('status text announces held only on a paged page', () => {
    const paged = setTeletextSubpageHold({ ...createTeletextReaderState(250), subpage: 1 }, true)
    const ready = setTeletextStatus(paged, 'ready')
    expect(teletextStatusText(ready, 3)).toBe('Teletext page 250, ready. Subpage 2/3. Held.')
    expect(teletextStatusText(setTeletextStatus(paged, 'ready'), 1)).toBe('Teletext page 250, ready.')
    const unheld = setTeletextStatus({ ...paged, subpageHold: false }, 'ready')
    expect(teletextStatusText(unheld, 3)).toBe('Teletext page 250, ready. Subpage 2/3.')
  })
})
