/**
 * Viewport sprite animation (Sprint 6a).
 *
 * The BOB/sprite authority is GridCore (`coordinates/bob`: `BobBlitter`,
 * sprite banks, z-order, background-save, fixed-step clock). This module
 * keeps the viewport's lightweight frame-pacing helper for in-widget
 * animation only; it deliberately holds no simulation state. `update()`
 * is the presentation clock: feed it simulated milliseconds (the GridCore
 * timing split — CPU time is engine-owned, simulation is step-driven).
 */
export interface SpriteFrame {
  id: string
  durationMs: number
  payload: unknown
}

export class SpriteAnimator {
  private frames: SpriteFrame[]
  private index = 0
  private elapsedMs = 0

  constructor(frames: SpriteFrame[]) {
    this.frames = frames
  }

  current(): SpriteFrame | null {
    return this.frames.length ? this.frames[this.index] : null
  }

  next(): SpriteFrame | null {
    if (!this.frames.length) return null
    this.index = (this.index + 1) % this.frames.length
    this.elapsedMs = 0
    return this.frames[this.index]
  }

  /**
   * Presentation pacing: advance by `deltaMs` of simulated time, flipping
   * frames whose `durationMs` has elapsed (per-frame durations honoured).
   */
  update(deltaMs: number): SpriteFrame | null {
    if (!this.frames.length || !(deltaMs > 0)) return this.current()
    this.elapsedMs += deltaMs
    let duration = this.frames[this.index].durationMs
    while (this.elapsedMs >= duration && duration > 0) {
      this.elapsedMs -= duration
      this.index = (this.index + 1) % this.frames.length
      duration = this.frames[this.index].durationMs
    }
    return this.current()
  }
}
