import { describe, expect, it } from "vitest";
import { createBuffer, createBufferCell } from "../src/buffer/cell";
import {
  bufferCellToCell,
  bufferToGrid,
  cellToBuffer,
  gridToBuffer,
} from "../src/buffer/convert";
import { writeBufferString } from "../src/buffer/transform";
import { createCell } from "../src/geometry/cell";
import { createGrid, setCell } from "../src/geometry/grid";

describe("cell model conversion", () => {
  it("converts a geometry cell to a buffer cell", () => {
    const cell = createCell("L340-AB-0000-0", 1, 2, 0);
    cell.char = "X";
    cell.fg = 2;
    cell.bg = 1;
    cell.bold = true;
    cell.dh = "top";
    cell.mosaic = true;

    const buf = cellToBuffer(cell);
    expect(buf.char).toBe("X");
    expect(buf.fg).toBe(2);
    expect(buf.bg).toBe(1);
    expect(buf.bold).toBe(true);
    expect(buf.dh).toBe("top");
    expect(buf.mosaic).toBe(true);
  });

  it("converts a populated grid to a 2D buffer", () => {
    const grid = createGrid(4, 3);
    const cell = createCell("L340-0201-0000-0", 2, 1, 0);
    cell.char = "#";
    cell.fg = 6;
    setCell(grid, cell);

    const buffer = gridToBuffer(grid);
    expect(buffer.length).toBe(3);
    expect(buffer[0].length).toBe(4);
    expect(buffer[1][2].char).toBe("#");
    expect(buffer[1][2].fg).toBe(6);
  });

  it("round-trips buffer -> grid -> buffer", () => {
    const buffer = writeBufferString(createBuffer(5, 2), 1, 0, "ABC", 3, 4);
    const grid = bufferToGrid(buffer);
    expect(grid.cols).toBe(5);
    expect(grid.rows).toBe(2);
    expect(grid.cells.size).toBe(10);

    const roundTrip = gridToBuffer(grid);
    expect(roundTrip[0][1].char).toBe("A");
    expect(roundTrip[0][2].char).toBe("B");
    expect(roundTrip[0][3].char).toBe("C");
    expect(roundTrip[0][1].fg).toBe(3);
    expect(roundTrip[0][1].bg).toBe(4);
  });

  it("bufferToGrid preserves display flags", () => {
    const buffer = createBuffer(2, 1);
    buffer[0][0] = {
      char: "M",
      fg: 7,
      bg: 0,
      bold: true,
      blink: true,
      mosaic: true,
    };
    const grid = bufferToGrid(buffer);
    const cell = grid.cells.get("0:0:0");
    expect(cell).toBeTruthy();
    expect(cell!.char).toBe("M");
    expect(cell!.bold).toBe(true);
    expect(cell!.blink).toBe(true);
    expect(cell!.mosaic).toBe(true);
  });

  it("round-trips every shared display attribute both directions", () => {
    const cell = createCell("L340-0201-0000-3", 2, 1, 3);
    cell.char = "Z";
    cell.fg = 5;
    cell.bg = 2;
    cell.bold = true;
    cell.blink = true;
    cell.dh = "bottom";
    cell.dw = "right";
    cell.mosaic = true;
    cell.width = 18;
    cell.concealed = true;

    const buf = cellToBuffer(cell);
    expect(buf).toEqual({
      char: "Z",
      fg: 5,
      bg: 2,
      bold: true,
      blink: true,
      dh: "bottom",
      dw: "right",
      mosaic: true,
      width: 18,
      concealed: true,
    });

    const back = bufferCellToCell(buf, 2, 1, 3);
    expect(back.char).toBe("Z");
    expect(back.fg).toBe(5);
    expect(back.bg).toBe(2);
    expect(back.bold).toBe(true);
    expect(back.blink).toBe(true);
    expect(back.dh).toBe("bottom");
    expect(back.dw).toBe("right");
    expect(back.mosaic).toBe(true);
    expect(back.width).toBe(18);
    expect(back.concealed).toBe(true);
    expect(back.x).toBe(2);
    expect(back.y).toBe(1);
    expect(back.layer).toBe(3);
  });

  it("round-trips dw left through grid<->buffer", () => {
    const buffer = createBuffer(2, 1);
    buffer[0][0] = createBufferCell("W", 1, 6, false, undefined, undefined, undefined, undefined, "left", true);
    const grid = bufferToGrid(buffer);
    expect(grid.cells.get("0:0:0")?.dw).toBe("left");
    expect(grid.cells.get("0:0:0")?.concealed).toBe(true);
    expect(gridToBuffer(grid)[0][0]).toEqual(buffer[0][0]);
  });

  it("round-trips dh top and width through grid<->buffer at a non-zero layer", () => {
    const buffer = createBuffer(3, 2);
    buffer[1][2] = {
      char: "W",
      fg: 1,
      bg: 6,
      bold: true,
      blink: true,
      dh: "top",
      mosaic: true,
      width: 24,
    };

    const grid = bufferToGrid(buffer, 2);
    expect(grid.cells.get("2:1:2")?.width).toBe(24);
    expect(grid.cells.get("2:1:2")?.dh).toBe("top");

    const roundTrip = gridToBuffer(grid, 2);
    expect(roundTrip[1][2]).toEqual(buffer[1][2]);
  });

  it("normalizes unset Cell display attributes in cellToBuffer", () => {
    const cell = createCell("L340-0000-0000-0", 0, 0, 0);
    cell.char = undefined;
    cell.fg = undefined;
    cell.bg = undefined;
    cell.bold = undefined;

    const buf = cellToBuffer(cell);
    expect(buf.char).toBe(" ");
    expect(buf.fg).toBe(7);
    expect(buf.bg).toBe(0);
    expect(buf.bold).toBe(false);
  });

  it("fills sparse grid positions with default buffer cells", () => {
    const grid = createGrid(3, 1);
    grid.cells.delete("1:0:0");

    const buffer = gridToBuffer(grid);
    expect(buffer[0].length).toBe(3);
    expect(buffer[0][1]).toEqual(createBufferCell());
  });

  it("handles empty buffer and empty grid", () => {
    const grid = bufferToGrid([]);
    expect(grid.cols).toBe(0);
    expect(grid.rows).toBe(0);
    expect(grid.cells.size).toBe(0);

    const buffer = gridToBuffer(grid);
    expect(buffer).toEqual([]);
  });

  it("pads ragged buffer rows instead of truncating or crashing", () => {
    const buffer = [
      [createBufferCell("A", 1, 2)],
      [createBufferCell("B", 3, 4), createBufferCell("C", 5, 6)],
    ];

    const grid = bufferToGrid(buffer);
    expect(grid.cols).toBe(2);
    expect(grid.rows).toBe(2);
    expect(grid.cells.get("0:0:0")?.char).toBe("A");
    expect(grid.cells.get("1:0:0")).toMatchObject({
      char: " ",
      fg: 7,
      bg: 0,
    });
    expect(grid.cells.get("1:1:0")?.char).toBe("C");
  });
});
