# Grid and World Stack Contract

**Status:** Active clarification, **partly superseded 2026-12-02** by
[GRID_UNIVERSE_MAP_SPEC.md](GRID_UNIVERSE_MAP_SPEC.md).
**Date:** 2026-08-28

> **Errata (2026-12-02).** Two claims below no longer hold and are kept only as history:
> `AA`/`33` are **not** a Grid column and row — the trailing groups are a UID path, where
> length is precision; and a Grid is **not** 40 × 25 Cells — the singular grid is 80 × 96
> sub-cells (120 × 160 dots). "Level = discrete scale, 100-unit steps, 2 × 2 children"
> survives unchanged. See the spec for the current contract.

This contract resolves older documents that used “layer” for a render channel,
depth plane, geographic zoom, and whole local map.

## Grid

A Grid is one flat, fixed-size collection of Cells. The uCode 1 world format
uses a maximum and default map size of **40×25 Cells**. *(Superseded 2026-12-02: the singular
grid is 80 × 96 sub-cells — 120 × 160 dots — per
[GRID_UNIVERSE_MAP_SPEC.md](GRID_UNIVERSE_MAP_SPEC.md).)* Grid editing changes
only this buffer; it does not silently create terrain/entity/render layers.

## World stack

The Layer surface is a world-stack editor. It orders and groups fixed-size Grid
documents at discrete scale levels. A stack entry is identified by a native
address such as `L200-AA33`:

- `L200` is the discrete scale level;
- `AA` is the base-36 Grid column; *(superseded: the trailing groups are a UID path — see
  [GRID_UNIVERSE_MAP_SPEC.md](GRID_UNIVERSE_MAP_SPEC.md))*
- `33` is the base-36 Grid row. *(superseded, as above)*

Levels advance in fixed 100-unit steps. Each parent Grid divides into exactly
four children (2×2) at the next level. This integer relationship is the
fractal/zoom contract; arbitrary continuous zoom is presentation only and does
not change stored coordinates.

The native editor and persisted format contain no latitude/longitude. External
geographic sources may be imported through an adapter which resolves them to a
world address, but geographic projection is not GridCore's source of truth.

## Vocabulary

- **Lattice:** atomic spatial unit.
- **Cell:** square or reading-register projection over lattice units.
- **Grid:** one fixed flat Cell buffer.
- **World stack:** ordered/grouped collection of addressed Grids.
- **Channel:** optional terrain, detail, foreground, lighting, collision or
  entity data inside a Grid document. A channel is not a zoom level.
- **Presentation zoom:** viewport magnification with no coordinate effect.

## Compatibility

Older strings such as `L100-AA10-0317-2` and WGS84 conversion APIs are legacy
or import-adapter formats. They must not dictate the Layer editor UI or the
native `ucode-world-stack-v1` document.

