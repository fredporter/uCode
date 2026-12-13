import { describe, expect, it } from "vitest";
import {
  BobBlitter,
  createBobFromAscii,
  createSpriteBank,
  SPRITE_BANK_VERSION,
  MAX_BOB_DIMENSION_DOTS,
  MAX_BOB_RAM_BYTES,
} from "../src/coordinates/bob";
import { DOT_PX, SQUARE_CELL, TALL_CELL } from "../src/coordinates/dot";
import { createBuffer } from "../src/buffer/cell";
import { createPixelBuffer, getPixel } from "../src/pixel/pixel-buffer";

describe("GridCore BOB (Blitter Object) Engine over 4×4 Dot Lattice", () => {
  it("enforces dot lattice invariants and maximum memory budgets", () => {
    const blitter = new BobBlitter();

    // 16x16 dots = 64x64 px (standard BOB size)
    const validDef = {
      id: 1,
      widthDots: 16,
      heightDots: 16,
      frames: [
        {
          widthDots: 16,
          heightDots: 16,
          dots: new Uint8Array(256),
          durationMs: 83,
        },
        {
          widthDots: 16,
          heightDots: 16,
          dots: new Uint8Array(256),
          durationMs: 83,
        },
      ],
    };

    blitter.defineBob(validDef);
    expect(blitter.hasDefinition(1)).toBe(true);

    const mem = blitter.calculateMemoryFootprint(validDef);
    // 64 * 64 * 2 frames * 1 byte = 8,192 bytes
    expect(mem.ramBytes).toBe(64 * 64 * 2);
    expect(mem.fitsBudget).toBe(true);
    expect(mem.ramBytes).toBeLessThanOrEqual(MAX_BOB_RAM_BYTES);
  });

  it("rejects BOB definitions that exceed 128x128 px lattice bounds", () => {
    const blitter = new BobBlitter();
    const oversizedDef = {
      id: "too-large",
      widthDots: MAX_BOB_DIMENSION_DOTS + 1, // > 32 dots (> 128px)
      heightDots: 16,
      frames: [{ widthDots: 33, heightDots: 16, dots: new Uint8Array(33 * 16) }],
    };

    expect(() => blitter.defineBob(oversizedDef)).toThrow(/exceed maximum/);
  });

  it("positions and moves BOBs via AMOS-style command syntax (BOB n, x, y, frame)", () => {
    const blitter = new BobBlitter();
    const def = createBobFromAscii(
      10,
      [
        ["11", "11"], // Frame 0 (2x2 dots = 8x8px)
        ["22", "22"], // Frame 1
      ],
      { "1": 1, "2": 2, " ": 0 },
    );
    blitter.defineBob(def);

    // Initial position BOB 10, 5, 8, 0
    const inst = blitter.bob(10, 5, 8, 0);
    expect(inst.x).toBe(5);
    expect(inst.y).toBe(8);
    expect(inst.activeFrame).toBe(0);
    expect(inst.visible).toBe(true);

    // Move to 12, 20 with frame 1
    blitter.bob(10, 12, 20, 1);
    expect(inst.x).toBe(12);
    expect(inst.y).toBe(20);
    expect(inst.activeFrame).toBe(1);

    // BOB OFF 10
    blitter.bobOff(10);
    expect(inst.visible).toBe(false);
  });

  it("advances animations and performs bounds bouncing over dot lattice", () => {
    const blitter = new BobBlitter();
    const def = createBobFromAscii(
      "hero",
      [
        ["1"],
        ["2"],
        ["3"],
      ],
      { "1": 1, "2": 2, "3": 3 },
      100, // 100ms per frame
    );
    blitter.defineBob(def);

    const inst = blitter.bob("hero", 0, 0, 0);
    blitter.setVelocity("hero", 2, 0); // 2 dots per step

    // Step 100ms
    blitter.step(100, { minDotX: 0, minDotY: 0, maxDotX: 10, maxDotY: 10, bounce: true });
    expect(inst.x).toBe(2);
    expect(inst.activeFrame).toBe(1);

    // Step another 100ms
    blitter.step(100, { minDotX: 0, minDotY: 0, maxDotX: 10, maxDotY: 10, bounce: true });
    expect(inst.x).toBe(4);
    expect(inst.activeFrame).toBe(2);

    // Step loop back to frame 0
    blitter.step(100, { minDotX: 0, minDotY: 0, maxDotX: 10, maxDotY: 10, bounce: true });
    expect(inst.x).toBe(6);
    expect(inst.activeFrame).toBe(0);
  });

  it("detects collisions between BOBs in dot lattice space", () => {
    const blitter = new BobBlitter();
    const defA = createBobFromAscii(1, [["11", "11"]], { "1": 1 }); // 2x2 dots
    const defB = createBobFromAscii(2, [["22", "22"]], { "2": 2 }); // 2x2 dots

    blitter.defineBob(defA);
    blitter.defineBob(defB);

    // Far apart -> No collision
    blitter.bob(1, 0, 0);
    blitter.bob(2, 10, 10);
    expect(blitter.checkCollisions()).toHaveLength(0);

    // Overlapping at (1, 1)
    blitter.bob(2, 1, 1);
    const collisions = blitter.checkCollisions();
    expect(collisions).toHaveLength(1);
    expect(collisions[0].overlapDots).toEqual({
      x: 1,
      y: 1,
      w: 1,
      h: 1,
    });
  });

  it("blits BOBs onto pixel buffer with 4x4 physical dot scaling", () => {
    const blitter = new BobBlitter();
    // 2x2 dots = 8x8 device pixels
    const def = createBobFromAscii(
      "gem",
      [["10", "02"]], // (0,0) color 1, (1,1) color 2
      { "1": 1, "2": 2, "0": 0 },
    );
    blitter.defineBob(def);
    blitter.bob("gem", 0, 0);

    const pxBuffer = createPixelBuffer(0, 16, 16);
    blitter.blitToPixelBuffer(pxBuffer, 16, 16);

    // Dot (0,0) covers pixels (0..3, 0..3) with color 1
    for (let y = 0; y < DOT_PX; y++) {
      for (let x = 0; x < DOT_PX; x++) {
        expect(getPixel(pxBuffer, x, y, 16, 16)).toBe(1);
      }
    }

    // Dot (1,1) covers pixels (4..7, 4..7) with color 2
    for (let y = 4; y < 4 + DOT_PX; y++) {
      for (let x = 4; x < 4 + DOT_PX; x++) {
        expect(getPixel(pxBuffer, x, y, 16, 16)).toBe(2);
      }
    }

    // Transparent dot (1,0) at (4..7, 0..3) should remain 0
    expect(getPixel(pxBuffer, 4, 0, 16, 16)).toBe(0);
  });

  it("blits BOBs onto cell GridBuffer", () => {
    const blitter = new BobBlitter();
    const def = createBobFromAscii(
      "ship",
      [["11", "11"]], // 2x2 dots = 1 square cell (8x8px)
      { "1": 5 },
    );
    blitter.defineBob(def);
    blitter.bob("ship", 2, 2); // cell (1, 1) in square register

    const grid = createBuffer(10, 10);
    blitter.blitToGridBuffer(grid, SQUARE_CELL);

    // Cell (1, 1) should now have the blitted character stamp with color 5
    expect(grid[1][1].char).toBe("▣");
    expect(grid[1][1].fg).toBe(5);
  });

  it("registers versioned sprite banks and rejects unregistered banks (Sprint 6a)", () => {
    const blitter = new BobBlitter();
    const hero = createBobFromAscii(1, [["11", "11"]], { "1": 1 });
    const gem = createBobFromAscii(2, [["22", "22"]], { "2": 2 });
    const bank = createSpriteBank("main", [hero, gem]);
    expect(bank.version).toBe(SPRITE_BANK_VERSION);
    expect(bank.definitions.every((d) => d.bankId === "main")).toBe(true);

    blitter.defineBank(bank);
    expect(blitter.getBank("main")).toBe(bank);
    expect(blitter.listBankDefinitions("main").map((d) => d.id)).toEqual([1, 2]);
    expect(blitter.bob(1, 0, 0).bankId).toBe("main");

    // A definition tagged with an unknown bank is refused.
    const stray = { ...createBobFromAscii(3, [["33"]], { "3": 3 }), bankId: "ghost" };
    expect(() => blitter.defineBob(stray)).toThrow(/unregistered sprite bank/);
    // Re-tagging into a different bank via the factory is refused.
    expect(() => createSpriteBank("other", [hero])).not.toThrow(); // untagged original is fine
    expect(() => createSpriteBank("other", bank.definitions)).toThrow(/refusing to re-tag/);
  });

  it("blits in zIndex order with placement-order tie-breaking (Sprint 6a)", () => {
    const blitter = new BobBlitter();
    blitter.defineBob(createBobFromAscii("low", [["11"]], { "1": 3 }));
    blitter.defineBob(createBobFromAscii("high", [["22"]], { "2": 5 }));
    // Place high first; zIndex must still win over placement order.
    blitter.bob("high", 0, 0, 0, { zIndex: 10 });
    blitter.bob("low", 0, 0, 0, { zIndex: -1 });

    const pxBuffer = createPixelBuffer(0, 16, 16);
    blitter.blitToPixelBuffer(pxBuffer, 16, 16);
    expect(getPixel(pxBuffer, 0, 0, 16, 16)).toBe(5);

    // Non-integer zIndex is refused.
    expect(() => blitter.bob("low", 0, 0, 0, { zIndex: 1.5 })).toThrow(/zIndex must be an integer/);
  });

  it("saves and restores pixel backgrounds per instance (Sprint 6a)", () => {
    const blitter = new BobBlitter();
    blitter.defineBob(createBobFromAscii("box", [["11", "11"]], { "1": 7 }));
    blitter.bob("box", 1, 1);

    const pxBuffer = createPixelBuffer(9, 16, 16);
    blitter.blitToPixelBuffer(pxBuffer, 16, 16, { saveBackground: true });
    expect(getPixel(pxBuffer, 4, 4, 16, 16)).toBe(7);
    expect(blitter.hasSavedBackground("box")).toBe(true);

    blitter.bobOff("box", { pixelBuffer: pxBuffer, bufWidthPx: 16, bufHeightPx: 16 });
    expect(getPixel(pxBuffer, 4, 4, 16, 16)).toBe(9);
    expect(blitter.hasSavedBackground("box")).toBe(false);
  });

  it("saves and restores grid backgrounds per instance (Sprint 6a)", () => {
    const blitter = new BobBlitter();
    blitter.defineBob(createBobFromAscii("ship", [["11", "11"]], { "1": 5 }));
    blitter.bob("ship", 2, 2);

    const grid = createBuffer(10, 10);
    grid[1][1].char = "X";
    grid[1][1].fg = 2;
    blitter.blitToGridBuffer(grid, SQUARE_CELL, { saveBackground: true });
    expect(grid[1][1].char).toBe("▣");

    blitter.bobOff("ship", { grid, register: SQUARE_CELL });
    expect(grid[1][1].char).toBe("X");
    expect(grid[1][1].fg).toBe(2);
  });

  it("clips negative-origin blits without throwing (Sprint 6a)", () => {
    const blitter = new BobBlitter();
    blitter.defineBob(createBobFromAscii("edge", [["11", "11"]], { "1": 4 }));
    blitter.bob("edge", -1, -1);
    const pxBuffer = createPixelBuffer(0, 16, 16);
    expect(() => blitter.blitToPixelBuffer(pxBuffer, 16, 16)).not.toThrow();
    // Only dot (1,1) of the 2x2 lands inside the buffer, at pixels (0..3, 0..3).
    expect(getPixel(pxBuffer, 0, 0, 16, 16)).toBe(4);
    expect(getPixel(pxBuffer, 5, 0, 16, 16)).toBe(0);
  });

  it("accumulates fixed-step simulation deterministically (Sprint 6a)", () => {
    const blitter = new BobBlitter();
    const def = createBobFromAscii("hero", [["1"], ["2"]], { "1": 1, "2": 2 }, 100);
    blitter.defineBob(def);
    const inst = blitter.bob("hero", 0, 0, 0);
    blitter.setVelocity("hero", 2, 0);

    // 30ms < one 50ms fixed step: no simulation, no animation.
    blitter.step(30, undefined, { fixedStepMs: 50 });
    expect(inst.x).toBe(0);
    expect(inst.activeFrame).toBe(0);
    // +30ms completes one 50ms step: one velocity application, 50ms animation.
    blitter.step(30, undefined, { fixedStepMs: 50 });
    expect(inst.x).toBe(2);
    expect(inst.activeFrame).toBe(0);
    // +100ms = two more steps; accumulated animation now crosses 100ms.
    blitter.step(100, undefined, { fixedStepMs: 50 });
    expect(inst.x).toBe(6);
    expect(inst.activeFrame).toBe(1);

    expect(() => blitter.step(10, undefined, { fixedStepMs: 0 })).toThrow(/fixedStepMs must be positive/);
  });
});
