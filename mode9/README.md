# uCode+ (Spatial & Vector Studio)

**uCode+** is the spatial, 3D, and vector creative surface of the uDos ecosystem. It consolidates spatial algebra, 3D scene models, scalable spatial vector lines beyond flat grid layers, and the **Banana Studio** surface (vector illustration & image generation) with uCore (GridCore) as its base.

---

## Architectural Taxonomy

- **uCode**: GridCore foundation, BBC BASIC, Mode 7 teletext, pixel editor, glyphs, and the primary uCode surface. Strictly flat, layer, and cell-based.
- **uCode+**: Spatial computing, 3D voxel scenes, spatial indexing, full-blown scalable spatial vector geometry, Banana Studio (Text-to-Vector, bitmap tracing, image intelligence), and rasterization engines (`uvcore`).
- **Legacy Consolidation**: Deprecates separate uCode3 and uCode4 references, consolidating all spatial concepts and vector surfaces into **uCode+**.

---

## Capabilities

- **Banana Studio Surface**: Vector illustration, bitmap tracing, and style presets (Blueprint, Teletext, Linocut, Pixel Art, Line Art).
- **Spatial Algebra & Scene Engine**: 3D spatial index, bounding queries, neighbor search, and neutral 3D scene/voxel models.
- **Scalable Spatial Vectors**: Extends GridCore concepts into scalable spatial vector geometry and multi-dimensional spatial layouts.
- **Rust Engine (`uvcore`):** High-performance SVG parser, software rasterizer (`tiny-skia`), and quantization into Bedstead glyphs and GridCore layers.

---

## Building & Testing

### Rust Engine
```bash
cargo build --release
cargo test
```

### Python Bindings & Tests
```bash
pytest tests
```

---

## Extension Manifest

Exposed as a uCore tool extension via `ucore-extension.json`:
- `id`: `ucode_plus`
- `name`: `uCode+ Spatial & Vector Studio`
- `api_prefix`: `/api/vector`

## Assistant integration planning

See the [assistant delivery sprints](docs/ASSISTANT_DELIVERY_SPRINTS.md) for the
Antigravity handoff, local assistants, BBC BASIC qualification, and OpenRouter
budgeting and rollout gates.

Docs index: [mode9/docs](docs/README.md).
