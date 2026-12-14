/**
 * Shared accessible-name / live-status / motion policy for GridCore surfaces
 * (Sprint F5). Pure functions of explicit inputs so every host — viewport
 * widgets, teletext, pixel/grid/layer editors — resolves the same text and
 * attributes instead of reinventing them per surface.
 *
 * Motion policy: `reducedMotion` simulates `prefers-reduced-motion`. When it
 * is on, animation playback and blink/flash timers are disabled and flashing
 * cells render in their visible (`blinkOn`) state — safe-flash behaviour is
 * therefore a tested policy, not a per-widget accident.
 */

export type MotionPreference = 'auto' | 'reduced' | 'no-preference'

export interface MotionPolicy {
  /** True when motion must be stilled (auto + media match, or explicit reduced). */
  reducedMotion: boolean
  /** Animation-frame advancement is a no-op under reduced motion. */
  allowAnimationPlayback: boolean
  /** Blink/flash timers must not run under reduced motion. */
  allowBlinkTimer: boolean
}

export function resolveMotionPolicy(
  preference: MotionPreference = 'auto',
  mediaPrefersReduced = false,
): MotionPolicy {
  const reducedMotion = preference === 'reduced' || (preference === 'auto' && mediaPrefersReduced)
  return {
    reducedMotion,
    allowAnimationPlayback: !reducedMotion,
    allowBlinkTimer: !reducedMotion,
  }
}

/** Whether a media query (or test double) reports reduced motion. */
export function mediaPrefersReducedMotion(
  get: () => { matches: boolean } | null | undefined,
): boolean {
  try {
    return get()?.matches === true
  } catch {
    return false
  }
}

/** Whether a media query (or test double) reports a coarse pointer. */
export function mediaPrefersCoarsePointer(
  get: () => { matches: boolean } | null | undefined,
): boolean {
  try {
    return get()?.matches === true
  } catch {
    return false
  }
}

/** Whether a media query (or test double) reports forced colours. */
export function mediaPrefersForcedColors(
  get: () => { matches: boolean } | null | undefined,
): boolean {
  try {
    return get()?.matches === true
  } catch {
    return false
  }
}

export type LiveStatusPoliteness = 'polite' | 'assertive'

/** Accessible name for a semantic region, optionally with cursor/selection context. */
export function regionAccessibleName(
  label: string,
  detail?: string,
  state?: { selected?: boolean; disabled?: boolean },
): string {
  const parts = [label.trim()]
  if (state?.selected) parts.push('selected')
  if (state?.disabled) parts.push('disabled')
  if (detail?.trim()) parts.push(detail.trim())
  return parts.filter(Boolean).join(', ')
}

/** Live-status text for an editor cursor (announced politely, never assertive). */
export function cursorAccessibleText(surface: string, x: number, y: number): string {
  return `${surface} editor canvas. Cursor at ${x},${y}.`
}

/** Live-status text for a teletext page navigation outcome. */
export function teletextPageStatusText(page: number, state: string): string {
  return `Teletext page ${page}, ${state}.`
}

export interface LiveStatusAttributes {
  role: 'status'
  'aria-live': LiveStatusPoliteness
  'aria-atomic': 'true'
}

/** Attributes every live status region in the widgets must carry. */
export function liveStatusAttributes(politeness: LiveStatusPoliteness = 'polite'): LiveStatusAttributes {
  return { role: 'status', 'aria-live': politeness, 'aria-atomic': 'true' }
}
