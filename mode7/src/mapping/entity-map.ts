/**
 * Entity Mapping Prototype — layer entities → Minecraft entities.
 *
 * Maps GridCore layer cells (char + fg/bg + z + behavior refs) to
 * Minecraft entity types with NBT data and positions.
 */

import type { UvoxLayerMapCell, UvoxBehaviorRef } from '../uvox/v2'

export interface MinecraftEntity {
  type: string
  position: { x: number; y: number; z: number }
  nbt?: Record<string, unknown>
  customName?: string
  persistent?: boolean
  tags?: string[]
}

export interface EntityMappingRule {
  layerMapId: string
  char?: string
  fg?: number
  bg?: number
  behaviorRef?: string
  entityType: string
  nbtTemplate?: Record<string, unknown>
  nameTemplate?: string
  yOffset?: number
}

export const DEFAULT_ENTITY_RULES: EntityMappingRule[] = [
  { layerMapId: 'entities', char: '@', fg: 11, entityType: 'minecraft:player', yOffset: 1 },
  { layerMapId: 'entities', char: 'M', fg: 1, entityType: 'minecraft:zombie', yOffset: 1 },
  { layerMapId: 'entities', char: 'S', fg: 10, entityType: 'minecraft:creeper', yOffset: 1 },
  { layerMapId: 'entities', char: 'K', fg: 5, entityType: 'minecraft:skeleton', yOffset: 1 },
  { layerMapId: 'entities', char: 'c', fg: 14, entityType: 'minecraft:chicken', yOffset: 0 },
  { layerMapId: 'entities', char: 'p', fg: 13, entityType: 'minecraft:pig', yOffset: 0 },
  { layerMapId: 'entities', char: 'C', fg: 8, entityType: 'minecraft:cow', yOffset: 0 },
  { layerMapId: 'entities', char: '*', entityType: 'minecraft:item', nbtTemplate: { Item: { id: 'minecraft:diamond', Count: 1 } }, yOffset: 0.5 },
  { layerMapId: 'entities', behaviorRef: 'lens:mob:hostile', entityType: 'minecraft:zombie', yOffset: 1 },
  { layerMapId: 'entities', behaviorRef: 'lens:mob:passive', entityType: 'minecraft:cow', yOffset: 0 },
  { layerMapId: 'entities', behaviorRef: 'lens:item:drop', entityType: 'minecraft:item', yOffset: 0.5 },
]

export function mapEntities(
  layerMaps: Array<{ id: string; cells: UvoxLayerMapCell[] }>,
  behaviorRefs: UvoxBehaviorRef[],
  heightDepthMap: { columns: Map<string, { minY: number; maxY: number; hasTerrain: boolean }>; seaLevel: number },
  rules: EntityMappingRule[] = DEFAULT_ENTITY_RULES
): MinecraftEntity[] {
  const entities: MinecraftEntity[] = []
  const behaviorRefMap = new Map<string, UvoxBehaviorRef>()
  for (const ref of behaviorRefs) {
    behaviorRefMap.set(ref.ref, ref)
  }

  for (const layerMap of layerMaps) {
    if (layerMap.id !== 'entities') continue

    for (const cell of layerMap.cells) {
      let rule = rules.find(r => r.behaviorRef && cell.behaviorRef === r.behaviorRef)
      if (!rule) {
        rule = rules.find(r =>
          r.layerMapId === layerMap.id &&
          (r.char === undefined || r.char === cell.char) &&
          (r.fg === undefined || r.fg === cell.fg) &&
          (r.bg === undefined || r.bg === cell.bg)
        )
      }

      if (!rule) continue

      const columnKey = `${cell.col},${cell.row}`
      const column = heightDepthMap.columns.get(columnKey)
      const surfaceY = column?.maxY ?? heightDepthMap.seaLevel
      const y = surfaceY + (rule.yOffset ?? 1)

      let nbt: Record<string, unknown> | undefined
      if (rule.nbtTemplate) {
        nbt = { ...rule.nbtTemplate }
      }

      if (cell.behaviorRef) {
        const behaviorRef = behaviorRefMap.get(cell.behaviorRef)
        if (behaviorRef?.params) {
          nbt = { ...nbt, ...behaviorRef.params }
        }
      }

      let customName: string | undefined
      if (rule.nameTemplate) {
        customName = rule.nameTemplate
          .replace('{char}', cell.char ?? '')
          .replace('{layer}', layerMap.id)
      }

      entities.push({
        type: rule.entityType,
        position: { x: cell.col + 0.5, y, z: cell.row + 0.5 },
        nbt,
        customName,
        persistent: true,
        tags: ['ucode2', `layer:${layerMap.id}`, `col:${cell.col}`, `row:${cell.row}`],
      })
    }
  }

  return entities
}

export function entitiesToSummonCommands(entities: MinecraftEntity[]): string[] {
  return entities.map(entity => {
    const { type, position, nbt, customName, tags } = entity
    const nbtParts: string[] = []

    if (nbt) {
      nbtParts.push(JSON.stringify(nbt))
    }
    if (customName) {
      nbtParts.push(`CustomName:'${JSON.stringify(customName).slice(1, -1)}'`)
    }
    if (tags && tags.length > 0) {
      nbtParts.push(`Tags:[${tags.map(t => `"${t}"`).join(',')}]`)
    }
    nbtParts.push('PersistenceRequired:1b')

    const nbtStr = nbtParts.length > 0 ? `{${nbtParts.join(',')}}` : ''
    return `summon ${type} ${position.x} ${position.y} ${position.z} ${nbtStr}`
  })
}