/**
 * GridCore BOB (Blitter Object) Engine — Animated Sprites over the 4×4 Dot Lattice.
 *
 * Implements canonical specifications from:
 * - global-knowledge/standards/GRIDCORE-STANDARDS.json (bob_blitter_objects)
 * - global-knowledge/standards/DEVICE-DISPLAY-STANDARDS.md (bob_budget)
 *
 * A BOB moves smoothly across the unified dot lattice (1 dot = 4x4 device pixels)
 * and can blit onto square registers (8x8 = 2x2 dots), tall registers (12x20 = 3x5 dots),
 * or continuous pixel buffers.
 *
 * Sprint 6a contract: versioned sprite banks (`SpriteBank`), per-instance
 * `zIndex` blit order, opt-in per-instance background save/restore, AABB
 * collision, and a timing split (CPU time is engine-owned and never read
 * here; simulation is `step`-driven; `deltaMs`/`fixedStepMs` pace
 * presentation). This is the single BOB authority — the Python runtime
 * mirrors it and the viewport renderer re-exports rather than redefines.
 */

import {
  DOT_PX,
  DotPoint,
  DotRect,
  dotsToPx,
  pxToDots,
  SQUARE_CELL,
  TALL_CELL,
  CellRegister,
  registerDotsW,
  registerDotsH,
} from "./dot";
import { GridBuffer, createBufferCell } from "../buffer/cell";
import { PixelBuffer, setPixel } from "../pixel/pixel-buffer";

export interface BobFrame {
  /** Width in dots (1 dot = 4px). */
  readonly widthDots: number;
  /** Height in dots (1 dot = 4px). */
  readonly heightDots: number;
  /** Indexed palette color for each dot (row-major). 0 indicates transparent. */
  readonly dots: Uint8Array | number[];
  /** Frame duration in milliseconds (default: 83ms ~ 12fps). */
  readonly durationMs?: number;
}

export interface BobDefinition {
  readonly id: string | number;
  readonly name?: string;
  readonly widthDots: number;
  readonly heightDots: number;
  readonly frames: BobFrame[];
  /** Palette index representing transparency (default: 0). */
  readonly transparentIndex?: number;
  /** Anchor/hotspot offset in dots (default: {x: 0, y: 0}). */
  readonly hotspot?: DotPoint;
  /**
   * Versioned sprite bank this definition belongs to (Sprint 6a).
   * When set, the bank must be registered on the blitter before the
   * definition is accepted. Prefer `createSpriteBank` to tag definitions.
   */
  readonly bankId?: string | number;
}

/**
 * A versioned container of BOB definitions (Sprint 6a). `version` is the
 * bank format revision, independent of the BOB frame format; bump it only
 * with a bank-shape change. Build banks with `createSpriteBank` so every
 * definition is tagged with the bank id.
 */
export interface SpriteBank {
  readonly id: string | number;
  readonly version: typeof SPRITE_BANK_VERSION;
  readonly definitions: BobDefinition[];
}

/** Background pixels captured under one BOB instance before a blit (Sprint 6a). */
export interface SavedPixelBackground {
  /** Clipped origin in device pixels within the target buffer. */
  readonly originXPx: number;
  readonly originYPx: number;
  readonly widthPx: number;
  readonly heightPx: number;
  /** Row-major pixels over the clipped rectangle. */
  readonly pixels: Uint8Array;
}

/** Grid cells captured under one BOB instance before a blit (Sprint 6a). */
export interface SavedGridBackground {
  readonly register: CellRegister;
  readonly cells: ReadonlyArray<{ row: number; col: number; cell: import("../buffer/cell").GridCell }>;
}

/** Opt-in blit behaviour (Sprint 6a). */
export interface BobBlitOptions {
  /** Capture each visible BOB's current background before painting it. */
  saveBackground?: boolean;
}

/** Optional restore targets for `bobOff` (Sprint 6a). */
export interface BobOffTargets {
  pixelBuffer?: PixelBuffer;
  bufWidthPx?: number;
  bufHeightPx?: number;
  grid?: GridBuffer;
  register?: CellRegister;
}

/** Timing options for `step` (Sprint 6a). */
export interface BobStepOptions {
  /**
   * Fixed simulation step in milliseconds. When set, `step` accumulates
   * elapsed time and only advances simulation in whole fixed steps, so
   * velocity-per-step is frame-rate independent. Animation pacing advances
   * by simulated time only. Default (unset) preserves the legacy behaviour:
   * velocity applies once per `step` call and animation uses `deltaMs`.
   */
  fixedStepMs?: number;
}

export interface BobInstance {
  readonly id: string | number;
  readonly def: BobDefinition;
  /** Horizontal position in dot lattice coordinates. */
  x: number;
  /** Vertical position in dot lattice coordinates. */
  y: number;
  /** Velocity in dots per step. */
  vx: number;
  /** Velocity in dots per step. */
  vy: number;
  /** Current animation frame index. */
  activeFrame: number;
  /** Accumulated milliseconds for frame pacing. */
  elapsedMs: number;
  /** Visibility toggle. */
  visible: boolean;
  /** Optional custom collision box in dots. Defaults to full frame dimensions. */
  collisionBox?: DotRect;
  /**
   * Blit order (Sprint 6a): lower paints first, higher paints over. Ties keep
   * first-placement order. Defaults to 0; must be an integer when set.
   */
  zIndex: number;
  /** Bank of the definition this instance was placed from, when any. */
  readonly bankId?: string | number;
}

export interface BobCollisionEvent {
  bob1: BobInstance;
  bob2: BobInstance;
  overlapDots: DotRect;
}

export const MAX_BOB_DIMENSION_PX = 128;
export const MAX_BOB_DIMENSION_DOTS = MAX_BOB_DIMENSION_PX / DOT_PX; // 32 dots
export const MAX_BOB_RAM_BYTES = 128 * 1024; // 128 KB
export const MAX_BOB_GIF_BYTES = 60 * 1024; // 60 KB

/** Sprite-bank format revision (Sprint 6a). Banks carry this version. */
export const SPRITE_BANK_VERSION = 1 as const;

/**
 * Build a versioned sprite bank, tagging every definition with the bank id.
 * Definitions already tagged with a different bank are refused.
 */
export function createSpriteBank(
  id: string | number,
  definitions: BobDefinition[],
): SpriteBank {
  for (const def of definitions) {
    if (def.bankId !== undefined && def.bankId !== id) {
      throw new Error(
        `BOB '${def.id}' belongs to bank '${def.bankId}', not '${id}'; refusing to re-tag`,
      );
    }
  }
  return {
    id,
    version: SPRITE_BANK_VERSION,
    definitions: definitions.map((def) =>
      def.bankId === id ? def : { ...def, bankId: id },
    ),
  };
}

export class BobBlitter {
  private definitions = new Map<string | number, BobDefinition>();
  private instances = new Map<string | number, BobInstance>();
  private banks = new Map<string | number, SpriteBank>();
  private savedPixelBackgrounds = new Map<string | number, SavedPixelBackground>();
  private savedGridBackgrounds = new Map<string | number, SavedGridBackground>();
  private fixedStepAccumulatorMs = 0;

  /**
   * Register a versioned sprite bank and all of its definitions (Sprint 6a).
   * Definitions are validated exactly as `defineBob` validates them; a bank
   * that fails validation is not registered.
   */
  defineBank(bank: SpriteBank): SpriteBank {
    if (bank.version !== SPRITE_BANK_VERSION) {
      throw new Error(
        `Sprite bank '${bank.id}' has unsupported version ${String(bank.version)} (expected ${SPRITE_BANK_VERSION})`,
      );
    }
    for (const def of bank.definitions) {
      if (def.bankId !== undefined && def.bankId !== bank.id) {
        throw new Error(
          `BOB '${def.id}' belongs to bank '${def.bankId}', not '${bank.id}'; refusing to register in bank '${bank.id}'`,
        );
      }
    }
    // Validate before mutating any state (the bank itself is allowed).
    for (const def of bank.definitions) this.validateDefinition(def, bank.id);
    this.banks.set(bank.id, bank);
    for (const def of bank.definitions) this.definitions.set(def.id, def);
    return bank;
  }

  getBank(id: string | number): SpriteBank | undefined {
    return this.banks.get(id);
  }

  listBanks(): SpriteBank[] {
    return Array.from(this.banks.values());
  }

  /** Definitions belonging to a bank, in registration order. */
  listBankDefinitions(bankId: string | number): BobDefinition[] {
    return Array.from(this.definitions.values()).filter((def) => def.bankId === bankId);
  }

  private validateDefinition(def: BobDefinition, registeringBankId?: string | number): void {
    if (
      def.widthDots > MAX_BOB_DIMENSION_DOTS ||
      def.heightDots > MAX_BOB_DIMENSION_DOTS
    ) {
      throw new Error(
        `BOB dimensions (${def.widthDots * DOT_PX}x${def.heightDots * DOT_PX}px) exceed maximum ${MAX_BOB_DIMENSION_PX}x${MAX_BOB_DIMENSION_PX}px limit`,
      );
    }
    if (!def.frames || def.frames.length === 0) {
      throw new Error(`BOB '${def.id}' must define at least one frame`);
    }
    const memory = this.calculateMemoryFootprint(def);
    if (!memory.fitsBudget) {
      throw new Error(
        `BOB '${def.id}' RAM footprint (${memory.ramBytes} bytes) exceeds maximum budget (${MAX_BOB_RAM_BYTES} bytes)`,
      );
    }
    if (
      def.bankId !== undefined &&
      def.bankId !== registeringBankId &&
      !this.banks.has(def.bankId)
    ) {
      throw new Error(
        `BOB '${def.id}' belongs to unregistered sprite bank '${def.bankId}'. Call defineBank() first.`,
      );
    }
  }

  /**
   * Register a new BOB animation asset.
   */
  defineBob(def: BobDefinition): void {
    this.validateDefinition(def);
    this.definitions.set(def.id, def);
  }

  getDefinition(id: string | number): BobDefinition | undefined {
    return this.definitions.get(id);
  }

  hasDefinition(id: string | number): boolean {
    return this.definitions.has(id);
  }

  /**
   * Classic AMOS/BBC BASIC command: BOB number, x, y, frame.
   * Positions or creates a BOB instance at integer dot lattice coordinates.
   */
  bob(
    id: string | number,
    xDots: number,
    yDots: number,
    frame?: number,
    opts?: { zIndex?: number },
  ): BobInstance {
    if (opts?.zIndex !== undefined && !Number.isInteger(opts.zIndex)) {
      throw new Error(`BOB '${id}' zIndex must be an integer, got ${opts.zIndex}`);
    }
    let instance = this.instances.get(id);
    if (!instance) {
      const def = this.definitions.get(id);
      if (!def) {
        throw new Error(
          `Cannot place undefined BOB '${id}'. Call defineBob() first.`,
        );
      }
      instance = {
        id,
        def,
        x: Math.round(xDots),
        y: Math.round(yDots),
        vx: 0,
        vy: 0,
        activeFrame: frame !== undefined ? frame % def.frames.length : 0,
        elapsedMs: 0,
        visible: true,
        zIndex: opts?.zIndex ?? 0,
        ...(def.bankId !== undefined ? { bankId: def.bankId } : {}),
      };
      this.instances.set(id, instance);
    } else {
      instance.x = Math.round(xDots);
      instance.y = Math.round(yDots);
      if (frame !== undefined) {
        instance.activeFrame = frame % instance.def.frames.length;
      }
      if (opts?.zIndex !== undefined) instance.zIndex = opts.zIndex;
      instance.visible = true;
    }
    return instance;
  }

  /**
   * Hide a BOB (AMOS BOB OFF id). When restore targets are supplied, any
   * background saved by `blitTo*Buffer(..., { saveBackground: true })` is
   * restored first — per-instance background-save with the documented
   * overlap artifact: overlapping BOBs restore in reverse blit order, so a
   * still-visible BOB under a restored one keeps its saved background.
   */
  bobOff(id: string | number, targets?: BobOffTargets): void {
    const inst = this.instances.get(id);
    if (inst) {
      if (targets?.pixelBuffer && targets.bufWidthPx && targets.bufHeightPx) {
        this.restorePixelBackground(id, targets.pixelBuffer, targets.bufWidthPx, targets.bufHeightPx);
      }
      if (targets?.grid) {
        this.restoreGridBackground(id, targets.grid, targets.register ?? SQUARE_CELL);
      }
      inst.visible = false;
    }
  }

  removeBob(id: string | number): boolean {
    this.savedPixelBackgrounds.delete(id);
    this.savedGridBackgrounds.delete(id);
    return this.instances.delete(id);
  }

  /** Instances in blit order: ascending `zIndex`, ties keep placement order. */
  private orderedInstances(): BobInstance[] {
    return Array.from(this.instances.values()).slice().sort((a, b) => a.zIndex - b.zIndex);
  }

  getInstance(id: string | number): BobInstance | undefined {
    return this.instances.get(id);
  }

  listInstances(): BobInstance[] {
    return Array.from(this.instances.values());
  }

  private savePixelBackground(
    inst: BobInstance,
    buffer: PixelBuffer,
    bufWidthPx: number,
    bufHeightPx: number,
  ): void {
    const frame = inst.def.frames[inst.activeFrame];
    const originXPx = Math.max(0, dotsToPx(inst.x));
    const originYPx = Math.max(0, dotsToPx(inst.y));
    const endXPx = Math.min(bufWidthPx, dotsToPx(inst.x + (frame?.widthDots ?? inst.def.widthDots)));
    const endYPx = Math.min(bufHeightPx, dotsToPx(inst.y + (frame?.heightDots ?? inst.def.heightDots)));
    const widthPx = Math.max(0, endXPx - originXPx);
    const heightPx = Math.max(0, endYPx - originYPx);
    const pixels = new Uint8Array(widthPx * heightPx);
    for (let y = 0; y < heightPx; y++) {
      for (let x = 0; x < widthPx; x++) {
        pixels[y * widthPx + x] = buffer[(originYPx + y) * bufWidthPx + (originXPx + x)];
      }
    }
    this.savedPixelBackgrounds.set(inst.id, { originXPx, originYPx, widthPx, heightPx, pixels });
  }

  private saveGridBackground(inst: BobInstance, grid: GridBuffer, reg: CellRegister): void {
    const frame = inst.def.frames[inst.activeFrame];
    const dotW = registerDotsW(reg);
    const dotH = registerDotsH(reg);
    const numRows = grid.length;
    const numCols = grid[0]?.length ?? 0;
    const seen = new Map<string, { row: number; col: number; cell: import("../buffer/cell").GridCell }>();
    for (let dy = 0; dy < (frame?.heightDots ?? 0); dy++) {
      for (let dx = 0; dx < (frame?.widthDots ?? 0); dx++) {
        const cellCol = Math.floor((inst.x + dx) / dotW);
        const cellRow = Math.floor((inst.y + dy) / dotH);
        if (cellRow >= 0 && cellRow < numRows && cellCol >= 0 && cellCol < numCols) {
          const key = `${cellRow},${cellCol}`;
          if (!seen.has(key)) seen.set(key, { row: cellRow, col: cellCol, cell: { ...grid[cellRow][cellCol] } });
        }
      }
    }
    this.savedGridBackgrounds.set(inst.id, { register: reg, cells: Array.from(seen.values()) });
  }

  /** Restore a pixel background saved by `saveBackground`; returns whether one existed. */
  restorePixelBackground(
    id: string | number,
    buffer: PixelBuffer,
    bufWidthPx: number,
    bufHeightPx: number,
  ): boolean {
    const saved = this.savedPixelBackgrounds.get(id);
    if (!saved) return false;
    for (let y = 0; y < saved.heightPx; y++) {
      const targetY = saved.originYPx + y;
      if (targetY < 0 || targetY >= bufHeightPx) continue;
      for (let x = 0; x < saved.widthPx; x++) {
        const targetX = saved.originXPx + x;
        if (targetX < 0 || targetX >= bufWidthPx) continue;
        buffer[targetY * bufWidthPx + targetX] = saved.pixels[y * saved.widthPx + x];
      }
    }
    this.savedPixelBackgrounds.delete(id);
    return true;
  }

  /** Restore a grid background saved by `saveBackground`; returns whether one existed. */
  restoreGridBackground(id: string | number, grid: GridBuffer, reg: CellRegister = SQUARE_CELL): boolean {
    const saved = this.savedGridBackgrounds.get(id);
    if (!saved || saved.register !== reg) return false;
    for (const { row, col, cell } of saved.cells) {
      if (row >= 0 && row < grid.length && col >= 0 && col < (grid[row]?.length ?? 0)) {
        grid[row][col] = { ...cell };
      }
    }
    this.savedGridBackgrounds.delete(id);
    return true;
  }

  /** Whether a pixel and/or grid background is currently saved for this BOB. */
  hasSavedBackground(id: string | number): boolean {
    return this.savedPixelBackgrounds.has(id) || this.savedGridBackgrounds.has(id);
  }

  setVelocity(id: string | number, vx: number, vy: number): void {
    const inst = this.instances.get(id);
    if (inst) {
      inst.vx = vx;
      inst.vy = vy;
    }
  }

  /**
   * Advance animation frames and physics step over dot lattice.
   *
   * Timing split (Sprint 6a): CPU time is engine/capsule-owned and never
   * read here; simulation advances by `step` calls (velocity is dots per
   * step); presentation pacing (`deltaMs`, optionally accumulated through
   * `fixedStepMs`) only paces animation frames. The default preserves the
   * legacy behaviour exactly: one velocity application per call, animation
   * driven by `deltaMs`, so existing callers are unaffected.
   */
  step(
    deltaMs: number,
    bounds?: {
      minDotX: number;
      minDotY: number;
      maxDotX: number;
      maxDotY: number;
      bounce?: boolean;
    },
    options?: BobStepOptions,
  ): void {
    const fixedStepMs = options?.fixedStepMs;
    if (fixedStepMs !== undefined && !(fixedStepMs > 0)) {
      throw new Error(`fixedStepMs must be positive, got ${fixedStepMs}`);
    }
    let simulatedMs = deltaMs;
    let simSteps = 1;
    if (fixedStepMs !== undefined) {
      this.fixedStepAccumulatorMs += deltaMs;
      simSteps = Math.floor(this.fixedStepAccumulatorMs / fixedStepMs);
      simulatedMs = simSteps * fixedStepMs;
      this.fixedStepAccumulatorMs -= simulatedMs;
    }
    for (const inst of this.instances.values()) {
      if (!inst.visible) continue;

      // Update position (once per simulated step)
      for (let s = 0; s < simSteps; s++) {
        inst.x += inst.vx;
        inst.y += inst.vy;
        if (bounds) {
          const w = inst.def.widthDots;
          const h = inst.def.heightDots;
          if (inst.x < bounds.minDotX) {
            inst.x = bounds.minDotX;
            if (bounds.bounce) inst.vx = -inst.vx;
          } else if (inst.x + w > bounds.maxDotX) {
            inst.x = bounds.maxDotX - w;
            if (bounds.bounce) inst.vx = -inst.vx;
          }
          if (inst.y < bounds.minDotY) {
            inst.y = bounds.minDotY;
            if (bounds.bounce) inst.vy = -inst.vy;
          } else if (inst.y + h > bounds.maxDotY) {
            inst.y = bounds.maxDotY - h;
            if (bounds.bounce) inst.vy = -inst.vy;
          }
        }
      }

      // Advance animation frame by simulated time
      if (inst.def.frames.length > 1) {
        inst.elapsedMs += simulatedMs;
        let currentFrameDuration =
          inst.def.frames[inst.activeFrame]?.durationMs ?? 83;
        while (inst.elapsedMs >= currentFrameDuration && currentFrameDuration > 0) {
          inst.elapsedMs -= currentFrameDuration;
          inst.activeFrame = (inst.activeFrame + 1) % inst.def.frames.length;
          currentFrameDuration =
            inst.def.frames[inst.activeFrame]?.durationMs ?? 83;
        }
      }
    }
  }

  /**
   * Check bounding box collisions between all active BOBs on dot lattice.
   */
  checkCollisions(): BobCollisionEvent[] {
    const collisions: BobCollisionEvent[] = [];
    const active = Array.from(this.instances.values()).filter((b) => b.visible);

    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const b1 = active[i];
        const b2 = active[j];

        const r1: DotRect = b1.collisionBox ?? {
          x: b1.x,
          y: b1.y,
          w: b1.def.widthDots,
          h: b1.def.heightDots,
        };
        const r2: DotRect = b2.collisionBox ?? {
          x: b2.x,
          y: b2.y,
          w: b2.def.widthDots,
          h: b2.def.heightDots,
        };

        const left = Math.max(r1.x, r2.x);
        const right = Math.min(r1.x + r1.w, r2.x + r2.w);
        const top = Math.max(r1.y, r2.y);
        const bottom = Math.min(r1.y + r1.h, r2.y + r2.h);

        if (left < right && top < bottom) {
          collisions.push({
            bob1: b1,
            bob2: b2,
            overlapDots: {
              x: left,
              y: top,
              w: right - left,
              h: bottom - top,
            },
          });
        }
      }
    }
    return collisions;
  }

  /**
   * Blit all active visible BOBs onto a high-res PixelBuffer (1 dot = 4x4 px).
   */
  blitToPixelBuffer(
    buffer: PixelBuffer,
    bufWidthPx: number,
    bufHeightPx: number,
    options?: BobBlitOptions,
  ): void {
    const transparentIdx = 0;
    for (const inst of this.orderedInstances()) {
      if (!inst.visible) continue;

      const frame = inst.def.frames[inst.activeFrame];
      if (!frame) continue;
      if (options?.saveBackground) {
        this.savePixelBackground(inst, buffer, bufWidthPx, bufHeightPx);
      }

      const trans = inst.def.transparentIndex ?? transparentIdx;
      const originXpx = dotsToPx(inst.x);
      const originYpx = dotsToPx(inst.y);

      for (let dy = 0; dy < frame.heightDots; dy++) {
        for (let dx = 0; dx < frame.widthDots; dx++) {
          const color = frame.dots[dy * frame.widthDots + dx];
          if (color === trans || color === 0) continue;

          // Stamp 4x4 physical pixels for each dot
          const pxBase = originXpx + dx * DOT_PX;
          const pyBase = originYpx + dy * DOT_PX;

          for (let py = 0; py < DOT_PX; py++) {
            const targetY = pyBase + py;
            if (targetY < 0 || targetY >= bufHeightPx) continue;
            for (let px = 0; px < DOT_PX; px++) {
              const targetX = pxBase + px;
              if (targetX < 0 || targetX >= bufWidthPx) continue;
              setPixel(buffer, targetX, targetY, color, bufWidthPx, bufHeightPx);
            }
          }
        }
      }
    }
  }

  /**
   * Blit active BOBs onto a cell-based GridBuffer (Square 2x2 dots or Tall 3x5 dots).
   */
  blitToGridBuffer(
    grid: GridBuffer,
    reg: CellRegister = SQUARE_CELL,
    options?: BobBlitOptions,
  ): void {
    const dotW = registerDotsW(reg);
    const dotH = registerDotsH(reg);
    const numRows = grid.length;
    const numCols = grid[0]?.length ?? 0;

    for (const inst of this.orderedInstances()) {
      if (!inst.visible) continue;

      const frame = inst.def.frames[inst.activeFrame];
      if (!frame) continue;
      if (options?.saveBackground) {
        this.saveGridBackground(inst, grid, reg);
      }

      const trans = inst.def.transparentIndex ?? 0;

      for (let dy = 0; dy < frame.heightDots; dy++) {
        for (let dx = 0; dx < frame.widthDots; dx++) {
          const color = frame.dots[dy * frame.widthDots + dx];
          if (color === trans || color === 0) continue;

          const globalDotX = inst.x + dx;
          const globalDotY = inst.y + dy;

          const cellCol = Math.floor(globalDotX / dotW);
          const cellRow = Math.floor(globalDotY / dotH);

          if (cellRow >= 0 && cellRow < numRows && cellCol >= 0 && cellCol < numCols) {
            // Paint cell foreground / block mosaic
            const currentCell = grid[cellRow][cellCol];
            grid[cellRow][cellCol] = createBufferCell(
              "▣",
              color,
              currentCell?.bg ?? 0,
            );
          }
        }
      }
    }
  }

  calculateMemoryFootprint(def: BobDefinition): {
    ramBytes: number;
    fitsBudget: boolean;
  } {
    const pxW = dotsToPx(def.widthDots);
    const pxH = dotsToPx(def.heightDots);
    const framesCount = Math.max(1, def.frames.length);
    // Formula from GRIDCORE-STANDARDS.json: width * height * frames * 1 byte
    const ramBytes = pxW * pxH * framesCount * 1;
    return {
      ramBytes,
      fitsBudget: ramBytes <= MAX_BOB_RAM_BYTES,
    };
  }

  clear(): void {
    this.instances.clear();
    this.savedPixelBackgrounds.clear();
    this.savedGridBackgrounds.clear();
    this.fixedStepAccumulatorMs = 0;
  }

  reset(): void {
    this.clear();
    this.definitions.clear();
    this.banks.clear();
  }
}

/**
 * Helper to construct a multi-frame BOB from ASCII art patterns.
 */
export function createBobFromAscii(
  id: string | number,
  asciiFrames: string[][],
  paletteMap: Record<string, number>,
  durationMs = 83,
): BobDefinition {
  const heightDots = asciiFrames[0]?.length ?? 0;
  const widthDots = asciiFrames[0]?.[0]?.length ?? 0;

  const frames: BobFrame[] = asciiFrames.map((lines) => {
    const dots = new Uint8Array(widthDots * heightDots);
    for (let y = 0; y < heightDots; y++) {
      const line = lines[y] || "";
      for (let x = 0; x < widthDots; x++) {
        const char = line[x] || " ";
        dots[y * widthDots + x] = paletteMap[char] ?? 0;
      }
    }
    return {
      widthDots,
      heightDots,
      dots,
      durationMs,
    };
  });

  return {
    id,
    widthDots,
    heightDots,
    frames,
    transparentIndex: 0,
  };
}
