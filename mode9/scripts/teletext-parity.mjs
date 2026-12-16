// Replay the After Hours fixtures through GridCore's own implementation so the
// Rust port in src/teletext.rs can be compared cell for cell.
//
//   node scripts/teletext-parity.mjs            # writes /tmp/gridcore-p<page>[-broadcast].json
//   cargo run --quiet -- --page 301 [--broadcast] > /tmp/rust-p301[-broadcast].json
//
// Master pages and 40-column decoder editions are both written: authored
// broadcast art when the fixture has it, otherwise the resample Rust performs.
import { readFileSync, writeFileSync } from "node:fs";

const entry =
  process.env.GRIDCORE_ENTRY ??
  new URL("../../uCode/packages/gridcore/dist/index.js", import.meta.url).href;
const {
  createBuffer,
  drawMosaicLine,
  drawMosaicRectangle,
  fillMosaicRegion,
  paintMosaicDot,
  stampMosaic,
} = await import(entry);

const root = process.env.UVCORE_TELETEXT_FIXTURES ?? "fixtures/teletext";
const pages = (process.env.UVCORE_TELETEXT_PAGES ?? "300,301,302,303,304,305")
  .split(",")
  .map(Number);

const BROADCAST_COLUMNS = 40;

function render(layer, columns, rows) {
  const buffer = createBuffer(columns, rows);
  for (const step of layer?.primitives ?? []) {
    const point = (pair) => ({ x: pair[0], y: pair[1] });
    const paint = { colour: step.colour ?? 7, erase: Boolean(step.erase) };
    switch (step.op) {
      case "dot":
        paintMosaicDot(buffer, step.at[0], step.at[1], paint);
        break;
      case "line":
        drawMosaicLine(buffer, point(step.from), point(step.to), paint);
        break;
      case "rect":
        drawMosaicRectangle(buffer, point(step.from), point(step.to), paint, Boolean(step.filled));
        break;
      case "fill":
        fillMosaicRegion(buffer, point(step.at), paint);
        break;
      case "stamp": {
        const width = Math.max(0, ...step.rows.map((row) => row.length));
        // Pad every row to the stamp width: GridCore indexes pixels as
        // y * width + x, so a ragged flatten would shift the motif.
        const pixels = step.rows.flatMap((row) =>
          Array.from({ length: width }, (_, index) => row[index] === "#"),
        );
        stampMosaic(buffer, point(step.at), { width, height: step.rows.length, pixels }, paint);
        break;
      }
      case "text":
        [...step.value].forEach((character, offset) => {
          if (character !== " ") {
            buffer[step.y][step.x + offset] = { char: character, fg: step.fg ?? 7, bg: 0 };
          }
        });
        break;
      default:
        throw new Error(`unknown op ${step.op}`);
    }
  }
  return buffer;
}

/** Mirror of resample_half in the engine: every second column, column 1 reserved. */
function resample(buffer) {
  const out = createBuffer(BROADCAST_COLUMNS, buffer.length);
  for (let y = 0; y < buffer.length; y++) {
    for (let x = 1; x < BROADCAST_COLUMNS; x++) out[y][x] = { ...buffer[y][x * 2] };
  }
  return out;
}

function cells(buffer) {
  const out = [];
  buffer.forEach((row, y) => row.forEach((cell, x) => {
    if (cell.char === " " && !cell.mosaic) return;
    out.push({ x, y, char: cell.char, fg: cell.fg, bg: cell.bg, mosaic: Boolean(cell.mosaic) });
  }));
  return out;
}

for (const page of pages) {
  const fixture = JSON.parse(readFileSync(`${root}/p${page}.json`, "utf8"));
  const master = {
    scene: render(fixture.scene, fixture.columns, fixture.rows),
    subject: render(fixture.subject, fixture.columns, fixture.rows),
  };
  const edition = {
    scene: fixture.broadcast?.scene
      ? render(fixture.broadcast.scene, BROADCAST_COLUMNS, fixture.rows)
      : resample(master.scene),
    subject: fixture.broadcast?.subject
      ? render(fixture.broadcast.subject, BROADCAST_COLUMNS, fixture.rows)
      : resample(master.subject),
  };

  writeFileSync(
    `/tmp/gridcore-p${page}.json`,
    JSON.stringify({ scene: cells(master.scene), subject: cells(master.subject) }),
  );
  writeFileSync(
    `/tmp/gridcore-p${page}-broadcast.json`,
    JSON.stringify({ scene: cells(edition.scene), subject: cells(edition.subject) }),
  );
  console.log(
    `p${page} master ${Object.entries(master).map(([id, b]) => `${id}:${cells(b).length}`).join(" ")}` +
      ` | broadcast ${Object.entries(edition).map(([id, b]) => `${id}:${cells(b).length}`).join(" ")}`,
  );
}

