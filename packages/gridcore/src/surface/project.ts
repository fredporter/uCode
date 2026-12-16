import { createBuffer, type GridBuffer } from '../buffer/cell'
import {
  decodeEncodedCell,
  deserializeLayerProject,
  encodeGridBuffer,
  serializeLayerProject,
  type EncodedGridCell,
  type LayerComposer,
  type LayerProjectDocumentV2,
} from '../layers/LayerComposer'
import { PixelAnimation, MAX_PIXEL_ANIMATION_PIXELS, type PixelAnimationDocument } from '../pixel/pixel-animation'
import { createPixelBuffer, type PixelBuffer } from '../pixel/pixel-buffer'

export const MAX_PROJECT_CELLS = 1_000_000

export interface ProjectDocument {
  format: 'ucode-project-v1'
  version: 1
  cols: number
  rows: number
  activeTab: string
  selectedLayer?: number
  grid: EncodedGridCell[][]
  pixel: {
    width: number
    height: number
    animation: PixelAnimationDocument
  }
  layers: LayerProjectDocumentV2
}

export interface ProjectState {
  cols: number
  rows: number
  activeTab: string
  selectedLayerId?: string | null
  gridBuffer: GridBuffer
  pixelEditor: { buffer: PixelBuffer; width: number; height: number }
  animation: PixelAnimation
  layerComposer: LayerComposer
}

export interface ProjectRestore {
  composer: LayerComposer
  selectedLayerId: string | null
  animation: PixelAnimation
  pixelBuffer: PixelBuffer
  gridBuffer: GridBuffer
}

function decodeBuffer(rows: number, cols: number, cells: unknown, label: string): GridBuffer {
  if (!Array.isArray(cells) || cells.length !== rows) throw new Error(`Invalid project ${label}`)
  const buffer = createBuffer(cols, rows)
  cells.forEach((row, y) => {
    if (!Array.isArray(row) || row.length !== cols) throw new Error(`Invalid project ${label} row ${y}`)
    row.forEach((cell, x) => {
      if (!cell || typeof cell !== 'object' || typeof (cell as EncodedGridCell).c !== 'string') {
        throw new Error(`Invalid project ${label} cell ${x},${y}`)
      }
      const encoded = cell as EncodedGridCell
      if (encoded.dh !== undefined && encoded.dh !== 'top' && encoded.dh !== 'bottom') {
        throw new Error(`Invalid project ${label} cell ${x},${y}`)
      }
      if (encoded.dw !== undefined && encoded.dw !== 'left' && encoded.dw !== 'right') {
        throw new Error(`Invalid project ${label} cell ${x},${y}`)
      }
      if (encoded.concealed !== undefined && typeof encoded.concealed !== 'boolean') {
        throw new Error(`Invalid project ${label} cell ${x},${y}`)
      }
      buffer[y][x] = decodeEncodedCell(encoded)
    })
  })
  return buffer
}

/** Serialize the shared project state (grid + pixel/animation + layers) losslessly. */
export function serializeProject(state: ProjectState): ProjectDocument {
  const layers = serializeLayerProject(state.layerComposer, state.selectedLayerId ?? null)
  return {
    format: 'ucode-project-v1',
    version: 1,
    cols: state.cols,
    rows: state.rows,
    activeTab: state.activeTab,
    ...(layers.selectedLayer !== undefined ? { selectedLayer: layers.selectedLayer } : {}),
    grid: encodeGridBuffer(state.gridBuffer),
    pixel: {
      width: state.pixelEditor.width,
      height: state.pixelEditor.height,
      animation: state.animation.serialize(),
    },
    layers,
  }
}

export interface DeserializedProject {
  cols: number
  rows: number
  /** The document's own pixel surface size (hosts must adopt it, not their default). */
  pixelWidth: number
  pixelHeight: number
  activeTab: string
  restored: ProjectRestore
}

/** Validate and restore a unified project document. */
export function deserializeProject(value: unknown): DeserializedProject {
  if (!value || typeof value !== 'object') throw new Error('Invalid project')
  const document = value as Partial<ProjectDocument>
  if (document.format !== 'ucode-project-v1') throw new Error('Unsupported project format')
  if (document.version !== 1) throw new Error('Unsupported project version')
  if (!Number.isInteger(document.cols) || !Number.isInteger(document.rows) || !document.cols || !document.rows) {
    throw new Error('Invalid project dimensions')
  }
  const cells = document.cols * document.rows
  if (cells > MAX_PROJECT_CELLS) throw new Error(`Project exceeds ${MAX_PROJECT_CELLS} cell limit`)
  if (!document.pixel || typeof document.pixel !== 'object') throw new Error('Invalid project pixel state')
  const { width, height } = document.pixel
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || !width || !height) {
    throw new Error('Invalid project pixel dimensions')
  }
  if (width * height > MAX_PIXEL_ANIMATION_PIXELS) {
    throw new Error(`Pixel animation frame exceeds ${MAX_PIXEL_ANIMATION_PIXELS} pixel limit`)
  }
  const gridBuffer = decodeBuffer(document.rows, document.cols, document.grid, 'grid')
  const layerDoc = document.layers
  if (!layerDoc || typeof layerDoc !== 'object') throw new Error('Invalid project layers')
  if (layerDoc.cols !== document.cols || layerDoc.rows !== document.rows) {
    throw new Error('Project layer dimensions do not match project dimensions')
  }
  const { composer, selectedLayerId } = deserializeLayerProject(layerDoc)
  const animation = PixelAnimation.deserialize(document.pixel.animation)
  const pixelBuffer = createPixelBuffer(0, width, height)
  animation.current().pixels.forEach((value, index) => { pixelBuffer[index] = value })
  return {
    cols: document.cols,
    rows: document.rows,
    pixelWidth: width,
    pixelHeight: height,
    activeTab: typeof document.activeTab === 'string' ? document.activeTab : 'terminal',
    restored: { composer, selectedLayerId, animation, pixelBuffer, gridBuffer },
  }
}
