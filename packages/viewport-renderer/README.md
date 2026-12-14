# @udos/viewport-renderer

Renderer package for grid data from @udos/gridcore.

## Exports

- ViewportWidget (abstract)
- TabHost (embeddable five-tab host: Terminal, Teletext, Pixel, Grid, Layer over one shared SurfaceStore; `Ctrl/Cmd+1…5` shortcuts; opt-in `persistKey` localStorage autosave)
- TerminalWidget (DOMViewport)
- TeletextWidget (CanvasViewport)
- PixelWidget, GridWidget, LayerWidget, GlyphPanelWidget (interactive editors)
- CanvasViewport and DOMViewport
- PETME64/Teletext50 font loaders
- USX/C64/Teletext/NES palettes
- CRT effects and animation helpers

## Build

```bash
npm run build
```
