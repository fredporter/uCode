/**
 * Shared touch-gesture refinement for the F3 editor canvases (Pixel/Grid/Layer).
 *
 * One-finger pointer drawing stays with each widget's existing pointer
 * handlers. This helper adds the two-finger layer on top, shared by all
 * three editors so pinch-to-zoom and two-finger pan behave identically
 * everywhere:
 *
 * - second pointer down → the in-progress one-finger stroke is suspended
 *   (the widget ends its stroke; its drag handlers ignore further moves
 *   because two pointers are tracked here);
 * - two pointers moving → pinch: zoom anchored at the finger midpoint,
 *   plus pan by the midpoint delta;
 * - pointers lifting → the gesture ends; the remaining finger does NOT
 *   resume drawing until it lifts and presses again (avoids a jump-paint
 *   from the stale one-finger position).
 *
 * Pointer events only (mouse/pen included, harmlessly): the host canvas
 * already sets `touch-action: none`, so the browser never scrolls while
 * editing. Pure geometry lives in gridcore (`zoomPanAtAnchor`); this module
 * only tracks pointers and forwards `panBy`/`setZoom` calls.
 */

export interface TouchGestureViewport {
  panBy(dx: number, dy: number): void
  setZoom(zoom: number, anchor?: { x: number; y: number }): void
  getZoom(): number
}

interface TrackedPointer {
  x: number
  y: number
}

export interface TouchGestureBinding {
  /** Number of pointers currently driving the pinch/pan gesture (0, 1 or 2). */
  pointerCount(): number
  /** True while the two-finger gesture is active. */
  isGesturing(): boolean
  detach(): void
}

/**
 * Attach the two-finger pinch/pan gesture to an editing canvas.
 *
 * `onGestureStart` (optional) runs when the second pointer lands — widgets
 * pass their `endStroke` so the suspended one-finger stroke commits as one
 * undo step instead of leaking into the pinch.
 */
export function attachTouchGestures(
  canvas: HTMLCanvasElement,
  viewport: TouchGestureViewport,
  onGestureStart?: () => void,
): TouchGestureBinding {
  const pointers = new Map<number, TrackedPointer>()
  let gesturing = false
  let lastMidpoint: TrackedPointer | null = null
  let lastDistance = 0

  const midpoint = () =>
    [...pointers.values()].reduce(
      (acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }),
      { x: 0, y: 0 },
    )

  const distance = (a: TrackedPointer, b: TrackedPointer) =>
    Math.hypot(a.x - b.x, a.y - b.y)

  const local = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  const onDown = (event: PointerEvent) => {
    pointers.set(event.pointerId, local(event))
    if (pointers.size === 2) {
      gesturing = true
      const [a, b] = [...pointers.values()]
      lastDistance = distance(a, b)
      lastMidpoint = midpoint()
      onGestureStart?.()
    }
  }

  const onMove = (event: PointerEvent) => {
    if (!pointers.has(event.pointerId)) return
    pointers.set(event.pointerId, local(event))
    if (!gesturing || pointers.size !== 2) return
    const [a, b] = [...pointers.values()]
    const mid = midpoint()
    const span = distance(a, b)
    if (lastMidpoint) {
      viewport.panBy(mid.x - lastMidpoint.x, mid.y - lastMidpoint.y)
    }
    if (span > 0 && lastDistance > 0 && span !== lastDistance) {
      viewport.setZoom(viewport.getZoom() * (span / lastDistance), { x: mid.x, y: mid.y })
    }
    lastMidpoint = mid
    lastDistance = span
  }

  const onEnd = (event: PointerEvent) => {
    pointers.delete(event.pointerId)
    if (pointers.size < 2) {
      gesturing = false
      lastMidpoint = null
      lastDistance = 0
    }
  }

  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerup', onEnd)
  canvas.addEventListener('pointercancel', onEnd)
  return {
    pointerCount: () => pointers.size,
    isGesturing: () => gesturing,
    detach() {
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onEnd)
      canvas.removeEventListener('pointercancel', onEnd)
      pointers.clear()
    },
  }
}

/**
 * Shared accessible sizing for toolbar controls (Sprint F5 CP4).
 *
 * Every widget toolbar sizes its buttons through this one helper so the
 * coarse-pointer minimum (44px, `MIN_COARSE_TARGET_PX`) and the
 * keyboard-visible focus outline (`FOCUS_VISIBLE_STYLE`) are applied
 * identically. Callers pass the coarse state their viewport resolved;
 * fine-pointer layout is left untouched.
 */
export function sizeControlsForPointer(
  controls: readonly HTMLElement[] | null | undefined,
  coarsePointer: boolean,
): void {
  if (!controls || !Array.isArray(controls)) return
  for (const control of controls) {
    const style = control.style as unknown as Record<string, string>
    if (coarsePointer) {
      style.minWidth = '44px'
      style.minHeight = '44px'
    }
    style.outlineStyle = 'solid'
    style.outlineWidth = '2px'
    style.outlineColor = 'CanvasText'
    style.outlineOffset = '2px'
  }
}
