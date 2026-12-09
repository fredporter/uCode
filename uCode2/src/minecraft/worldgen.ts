/**
 * Minecraft World Generation — structure files and biome configuration.
 *
 * Stub for .litematic/.schem export (deferred to post-checkpoint).
 * Provides interfaces for future structure generation.
 */

export interface StructureFile {
  /** Structure format version. */
  formatVersion: number
  /** Structure size in blocks [x, y, z]. */
  size: [number, number, number]
  /** Palette of block states. */
  palette: StructurePaletteEntry[]
  /** Block indices (palette index per block). */
  blocks: number[]
  /** Entities in structure. */
  entities?: StructureEntity[]
  /** Block entities (chests, furnaces, etc.). */
  blockEntities?: StructureBlockEntity[]
}

export interface StructurePaletteEntry {
  /** Block state ID (e.g., 'minecraft:grass_block[snowy=false]'). */
  name: string
  /** Block properties. */
  properties?: Record<string, string | boolean | number>
}

export interface StructureEntity {
  /** Entity type. */
  type: string
  /** Position relative to structure origin. */
  pos: [number, number, number]
  /** NBT data. */
    nbt?: Record<string, unknown>
}

export interface StructureBlockEntity {
  /** Block entity type. */
  type: string
  /** Position. */
  pos: [number, number, number]
  /** NBT data. */
  nbt: Record<string, unknown>
}

/**
 * Convert height/depth map to a structure file.
 * Deferred — returns stub for now.
 */
export function heightDepthToStructure(
  _heightDepthMap: any,
  _options: any = {}
): StructureFile {
  // TODO: Implement .litematic/.schem export
  // For now, return minimal valid structure
  return {
    formatVersion: 1,
    size: [1, 1, 1],
    palette: [{ name: 'minecraft:air' }],
    blocks: [0],
  }
}

/**
 * Biome configuration for datapack worldgen.
 */
export interface BiomeConfig {
  /** Biome ID. */
  biome: string
  /** Temperature. */
  temperature: number
  /** Downfall (rain/snow). */
  downfall: number
  /** Precipitation type. */
  precipitation: 'rain' | 'snow' | 'none'
  /** Category for mob spawning. */
  category: 'ocean' | 'plains' | 'desert' | 'forest' | 'extreme_hills' | 'taiga' | 'swamp' | 'river' | 'nether' | 'the_end' | 'underground' | 'cave' | 'none'
}

/** Default biome mapping from elevation. */
export function elevationToBiome(elevationMetres: number): BiomeConfig {
  if (elevationMetres < 0) {
    return {
      biome: 'minecraft:ocean',
      temperature: 0.5,
      downfall: 0.5,
      precipitation: 'rain',
      category: 'ocean',
    }
  }
  if (elevationMetres < 60) {
    return {
      biome: 'minecraft:plains',
      temperature: 0.8,
      downfall: 0.4,
      precipitation: 'rain',
      category: 'plains',
    }
  }
  if (elevationMetres < 150) {
    return {
      biome: 'minecraft:forest',
      temperature: 0.7,
      downfall: 0.6,
      precipitation: 'rain',
      category: 'forest',
    }
  }
  if (elevationMetres < 300) {
    return {
      biome: 'minecraft:extreme_hills',
      temperature: 0.5,
      downfall: 0.3,
      precipitation: 'snow',
      category: 'extreme_hills',
    }
  }
  return {
    biome: 'minecraft:snowy_peaks',
    temperature: 0.0,
    downfall: 0.8,
    precipitation: 'snow',
    category: 'extreme_hills',
  }
}

/**
 * Generate biome configuration for a region.
 * Deferred — returns stub for now.
 */
export function generateBiomeConfig(_heightDepthMap: any): BiomeConfig[] {
  // TODO: Implement proper biome generation
  return [elevationToBiome(0)]
}