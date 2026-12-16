/**
 * Minecraft Datapack Generator — uvox/2 → valid datapack.
 *
 * Generates pack.mcmeta, data/ucode2/... functions, and structure files.
 * Target: Minecraft 1.21.4+ (datapack format 48).
 */

import type { UvoxV2Manifest } from '../uvox/v2'
import type { HeightDepthMap } from '../spatial/height-depth'
import type { MinecraftEntity } from '../mapping/entity-map'
import { columnToFillCommands } from '../spatial/height-depth'
import { entitiesToSummonCommands } from '../mapping/entity-map'

export const DATAPACK_FORMAT = 48
export const NAMESPACE = 'ucode2'

export interface DatapackOptions {
  worldName?: string
  baseX?: number
  baseZ?: number
  surfaceBlock?: string
  subsurfaceBlock?: string
  waterBlock?: string
  includeEntities?: boolean
  includeTick?: boolean
}

export interface DatapackResult {
  files: Map<string, string>
  entryFunction: string
  tickFunction?: string
}

export function generateDatapack(
  manifest: UvoxV2Manifest,
  heightDepthMap: HeightDepthMap,
  entities: MinecraftEntity[],
  options: DatapackOptions = {}
): DatapackResult {
  const {
    worldName = 'ucode2_world',
    baseX = 0,
    baseZ = 0,
    surfaceBlock = 'grass_block',
    subsurfaceBlock = 'stone',
    waterBlock = 'water',
    includeEntities = true,
    includeTick = false,
  } = options

  const files = new Map<string, string>()

  files.set('pack.mcmeta', JSON.stringify({
    pack: {
      pack_format: DATAPACK_FORMAT,
      description: `uCode 2 Export: ${manifest.exportId}`,
    },
  }, null, 2))

  const generateCommands = [
    `# uCode 2 World Generation`,
    `# Export: ${manifest.exportId}`,
    `# Generated: ${manifest.createdAt}`,
    `#`,
    `# Run with: /function ucode2:generate`,
    `#`,
    ``,
  ]

  for (const [key, column] of heightDepthMap.columns) {
    if (!column.hasTerrain) continue
    const commands = columnToFillCommands(column, baseX, baseZ, {
      surfaceBlock,
      subsurfaceBlock,
      waterBlock,
    })
    generateCommands.push(...commands)
  }

  generateCommands.push('', '# Water columns')
  for (const [key, column] of heightDepthMap.columns) {
    if (column.hasTerrain) continue
    const commands = columnToFillCommands(column, baseX, baseZ, {
      surfaceBlock,
      subsurfaceBlock,
      waterBlock,
    })
    generateCommands.push(...commands)
  }

  files.set(`data/${NAMESPACE}/functions/generate.mcfunction`, generateCommands.join('\n'))

  if (includeEntities && entities.length > 0) {
    const entityCommands = [
      `# uCode 2 Entity Spawning`,
      `# Export: ${manifest.exportId}`,
      `#`,
      ``,
      ...entitiesToSummonCommands(entities),
    ]
    files.set(`data/${NAMESPACE}/functions/spawn_entities.mcfunction`, entityCommands.join('\n'))
  }

  if (includeTick) {
    const tickCommands = [
      `# uCode 2 Tick Function`,
      `# Runs every tick for animated elements`,
      `#`,
      `scoreboard players add ucode2_timer ucode2_timer 1`,
      ``,
      `# TODO: BOB animation, sprite cycling, etc.`,
    ]
    files.set(`data/${NAMESPACE}/functions/tick.mcfunction`, tickCommands.join('\n'))
  }

  const loadCommands = [
    `# uCode 2 Datapack Load`,
    `# Runs once when datapack is loaded`,
    `#`,
    `function ${NAMESPACE}:generate`,
    includeEntities && entities.length > 0 ? `function ${NAMESPACE}:spawn_entities` : '',
    `scoreboard objectives add ucode2_timer dummy "uCode 2 Timer"`,
  ].filter(Boolean)
  files.set(`data/${NAMESPACE}/functions/load.mcfunction`, loadCommands.join('\n'))

  if (includeTick) {
    files.set(`data/${NAMESPACE}/tags/functions/tick.json`, JSON.stringify({
      values: [`${NAMESPACE}:tick`],
    }, null, 2))
  }

  files.set(`data/${NAMESPACE}/tags/functions/load.json`, JSON.stringify({
    values: [`${NAMESPACE}:load`],
  }, null, 2))

  files.set(`data/${NAMESPACE}/advancements/root.json`, JSON.stringify({
    criteria: { installed: { trigger: 'minecraft:tick' } },
    rewards: { function: `${NAMESPACE}:load` },
    display: {
      title: { translate: 'advancements.ucode2.title' },
      description: { translate: 'advancements.ucode2.description' },
      frame: 'task',
      show_toast: true,
      announce_to_chat: true,
      hidden: false,
    },
  }, null, 2))

  return { files, entryFunction: `${NAMESPACE}:generate`, tickFunction: includeTick ? `${NAMESPACE}:tick` : undefined }
}

export async function writeDatapack(
  result: DatapackResult,
  outputDir: string
): Promise<void> {
  const { writeFile, mkdir } = await import('node:fs/promises')
  const path = await import('node:path')

  for (const [relPath, content] of result.files) {
    const fullPath = path.join(outputDir, relPath)
    await mkdir(path.dirname(fullPath), { recursive: true })
    await writeFile(fullPath, content, 'utf-8')
  }
}

export function validateDatapack(result: DatapackResult): { valid: boolean; errors: string[] } {
  const errors: string[] = []

  if (!result.files.has('pack.mcmeta')) {
    errors.push('Missing pack.mcmeta')
  }

  if (!result.files.has(`data/${NAMESPACE}/functions/generate.mcfunction`)) {
    errors.push('Missing generate function')
  }

  if (!result.files.has(`data/${NAMESPACE}/tags/functions/load.json`)) {
    errors.push('Missing load tag')
  }

  try {
    const mcmeta = JSON.parse(result.files.get('pack.mcmeta') ?? '{}')
    if (!mcmeta.pack || typeof mcmeta.pack.pack_format !== 'number') {
      errors.push('Invalid pack.mcmeta format')
    }
  } catch {
    errors.push('pack.mcmeta is not valid JSON')
  }

  return { valid: errors.length === 0, errors }
}