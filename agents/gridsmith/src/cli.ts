#!/usr/bin/env node
import { loadOrCreateGrid, saveGrid } from './tools/workspace'
import {
  GRIDSMITH_TOOLS,
  createGridWorld,
  convertLatLonToUCode,
  convertUCodeToLatLon,
  importAmosProgram,
  importBasicProgram,
  editCell,
  composeGridLayers,
  exportUvox,
  findPath,
  createWorld,
  sourceMiner,
  lensCraft,
  skinWeaver,
  writeSkinManifest,
  commandScribe,
  inspireEngine,
  ucodeWeaver,
} from './index'

function argValue(args: string[], flag: string, fallback?: string): string | undefined {
  const index = args.indexOf(flag)
  if (index === -1 || index + 1 >= args.length) return fallback
  return args[index + 1]
}

function printJson(value: unknown): void {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`)
}

function fail(message: string): void {
  process.stderr.write(`${message}\n`)
  process.exitCode = 1
}

const JSON_PARSE_FAILED = Symbol('json-parse-failed')

/** Parse a JSON flag value; on error report + exit 1 and return the sentinel. */
function parseJsonFlag<T>(value: string, flag: string): T | typeof JSON_PARSE_FAILED {
  try {
    return JSON.parse(value) as T
  } catch (error) {
    fail(`Error: invalid JSON for ${flag}: ${error instanceof Error ? error.message : String(error)}`)
    return JSON_PARSE_FAILED
  }
}

/**
 * Parse a numeric flag; on NaN report + exit 1 and return null.
 * Absent flag: `fallback` when given, otherwise `undefined` (optional flag
 * left unset — callers decide whether that is an error). A present but
 * non-numeric value is always an error.
 */
function numberFlag(args: string[], flag: string, fallback?: number): number | undefined | null {
  const raw = argValue(args, flag)
  if (raw === undefined) return fallback
  const value = Number(raw)
  if (Number.isNaN(value)) {
    fail(`Error: ${flag} must be a number, got ${JSON.stringify(raw)}`)
    return null
  }
  return value
}

function printUsage(): void {
  process.stdout.write(
    [
      'GridSmith CLI',
      '',
      'Commands:',
      '  tools list',
      '  world create --name "My World" --type dungeon [--cols 80 --rows 24 --seed 42]',
      '  world import-basic --program <file|code> --world-name "Name"',
      '  world import-amos --program <file|code> --world-name "Name"',
      '  grid create [--grid-id mygrid] [--cols 80 --rows 24]',
      '  cell edit --grid-id mygrid --x 0 --y 0 [--layer 0] --char X --fg 7 --bg 0',
      '  layers compose --grid-id mygrid [--layers 0,1,2]',
      '  uvox export --grid-id mygrid --output output.uvox',
      '  path find --grid-id mygrid --start-x 0 --start-y 0 --end-x 10 --end-y 10 [--layer 0]',
      '  location latlon-to-ucode --lat -33.8688 --lon 151.2093 --level 340',
      '  location ucode-to-latlon --coord L340-0A0B-0000-0',
      '  skill source-miner --source <path> [--language 6502] [--patterns *.asm] [--exclude test_*]',
      '  skill lens-craft --miner-report <json> --module <name> [--output <path>]',
      '  skill skin-weaver --assets <json> [--palette bbc_mode7] [--output <dir>]',
      '  skill command-scribe --miner-report <json> --program <name> [--type adapt-source]',
      '  skill inspire-engine --game <name> [--sources <json>] [--runtime bbc_basic_sdl] [--display teletext]',
      '  skill ucode-weaver --gdd <json> --program <name> [--runtime bbc_basic_sdl] [--display teletext]',
    ].join('\n') + '\n',
  )
}

// Persisted grid store (S3): grids survive across processes via
// <workspace>/grids/<id>.json, so the subprocess-per-call bridge keeps edits.
async function getOrCreateGrid(id: string, cols = 80, rows = 24) {
  return loadOrCreateGrid(id, cols, rows)
}

async function saveGridOrExit(grid: Awaited<ReturnType<typeof getOrCreateGrid>>, gridId: string): Promise<boolean> {
  try {
    await saveGrid(grid, gridId)
    return true
  } catch (error) {
    process.stderr.write(`${String(error)}\n`)
    process.exitCode = 1
    return false
  }
}

function main(): void {
  const args = process.argv.slice(2)
  const [section, action] = args

  if (!section) {
    printUsage()
    process.exitCode = 1
    return
  }

  if (section === 'tools' && action === 'list') {
    printJson({ tools: GRIDSMITH_TOOLS })
    return
  }

  if (section === 'world' && action === 'create') {
    const name = argValue(args, '--name', 'New World') || 'New World'
    const type = argValue(args, '--type', 'earth') as 'earth' | 'dungeon' | 'vault' | 'library'
    const cols = numberFlag(args, '--cols', 80)
    const rows = numberFlag(args, '--rows', 24)
    const seedRaw = numberFlag(args, '--seed')
    if (cols === null || rows === null || seedRaw === null || cols === undefined || rows === undefined) return
    const seed = seedRaw || undefined
    createWorld({ name, type, cols, rows, seed })
      .then(result => printJson(result))
      .catch(error => {
        process.stderr.write(`${String(error)}\n`)
        process.exitCode = 1
      })
    return
  }

  if (section === 'world' && action === 'import-basic') {
    const program = argValue(args, '--program', '') || ''
    const worldName = argValue(args, '--world-name', 'Imported BASIC World') || 'Imported BASIC World'
    importBasicProgram(program, worldName)
      .then(result => printJson(result))
      .catch(error => {
        process.stderr.write(`${String(error)}\n`)
        process.exitCode = 1
      })
    return
  }

  if (section === 'world' && action === 'import-amos') {
    const program = argValue(args, '--program', '') || ''
    const worldName = argValue(args, '--world-name', 'Imported AMOS World') || 'Imported AMOS World'
    importAmosProgram(program, worldName)
      .then(result => printJson(result))
      .catch(error => {
        process.stderr.write(`${String(error)}\n`)
        process.exitCode = 1
      })
    return
  }

  if (section === 'grid' && action === 'create') {
    const gridId = argValue(args, '--grid-id', `grid-${Date.now()}`) || `grid-${Date.now()}`
    const cols = numberFlag(args, '--cols', 80)
    const rows = numberFlag(args, '--rows', 24)
    if (cols === null || rows === null || cols === undefined || rows === undefined) return
    const world = createGridWorld(cols, rows)
    saveGrid(world.grid, gridId)
      .then(() => printJson({ gridId, cols: world.cols, rows: world.rows, cellCount: world.cellCount }))
      .catch(error => {
        process.stderr.write(`${String(error)}\n`)
        process.exitCode = 1
      })
    return
  }

  if (section === 'cell' && action === 'edit') {
    const gridId = argValue(args, '--grid-id', 'default') || 'default'
    const x = numberFlag(args, '--x', 0)
    const y = numberFlag(args, '--y', 0)
    const layer = numberFlag(args, '--layer', 0)
    if (x === null || y === null || layer === null || x === undefined || y === undefined || layer === undefined) return
    const fg = numberFlag(args, '--fg')
    const bg = numberFlag(args, '--bg')
    if (fg === null || bg === null) return
    const char = argValue(args, '--char')
    const data: Record<string, unknown> = {}
    if (char !== undefined) data.char = char
    if (fg !== undefined) data.fg = fg
    if (bg !== undefined) data.bg = bg
    getOrCreateGrid(gridId)
      .then(async grid => {
        const result = editCell(grid, x, y, layer, data)
        if (await saveGridOrExit(grid, gridId)) printJson(result)
      })
      .catch(error => {
        process.stderr.write(`${String(error)}\n`)
        process.exitCode = 1
      })
    return
  }

  if (section === 'layers' && action === 'compose') {
    const gridId = argValue(args, '--grid-id', 'default') || 'default'
    const layersStr = argValue(args, '--layers', '0,1,2,3,4,5')
    const layers = (layersStr || '0,1,2,3,4,5').split(',').map(Number)
    getOrCreateGrid(gridId)
      .then(grid => {
        const result = composeGridLayers(grid, layers)
        printJson({ cellCount: result.cellCount, layerCount: result.layers.length })
      })
      .catch(error => {
        process.stderr.write(`${String(error)}\n`)
        process.exitCode = 1
      })
    return
  }

  if (section === 'uvox' && action === 'export') {
    const gridId = argValue(args, '--grid-id', 'default') || 'default'
    const output = argValue(args, '--output', 'output.uvox') || 'output.uvox'
    const formatRaw = argValue(args, '--format', 'v1') || 'v1'
    if (formatRaw !== 'v1' && formatRaw !== 'v2') {
      process.stderr.write(`Error: --format must be v1 or v2, got ${JSON.stringify(formatRaw)}\n`)
      process.exitCode = 1
      return
    }
    const exportId = argValue(args, '--export-id')
    const createdAt = argValue(args, '--created-at')
    getOrCreateGrid(gridId)
      .then(grid => exportUvox(grid, gridId, output, {
        format: formatRaw,
        ...(exportId ? { exportId } : {}),
        ...(createdAt ? { createdAt } : {}),
      }))
      .then(result => printJson(result))
      .catch(error => {
        process.stderr.write(`${String(error)}\n`)
        process.exitCode = 1
      })
    return
  }

  if (section === 'path' && action === 'find') {
    const gridId = argValue(args, '--grid-id', 'default') || 'default'
    const startX = numberFlag(args, '--start-x', 0)
    const startY = numberFlag(args, '--start-y', 0)
    const endX = numberFlag(args, '--end-x', 0)
    const endY = numberFlag(args, '--end-y', 0)
    const layer = numberFlag(args, '--layer', 0)
    if (startX === null || startY === null || endX === null || endY === null || layer === null || startX === undefined || startY === undefined || endX === undefined || endY === undefined || layer === undefined) return
    getOrCreateGrid(gridId)
      .then(grid => printJson(findPath(grid, startX, startY, endX, endY, layer)))
      .catch(error => {
        process.stderr.write(`${String(error)}\n`)
        process.exitCode = 1
      })
    return
  }

  if (section === 'location' && action === 'latlon-to-ucode') {
    const lat = numberFlag(args, '--lat')
    const lon = numberFlag(args, '--lon')
    const level = numberFlag(args, '--level', 340)
    if (lat === null || lon === null || level === null) return
    if (lat === undefined || lon === undefined || level === undefined) {
      fail('Error: --lat and --lon required (numeric)')
      return
    }
    printJson({ coord: convertLatLonToUCode(lat, lon, level) })
    return
  }

  if (section === 'location' && action === 'ucode-to-latlon') {
    const coord = argValue(args, '--coord', '') || ''
    printJson({ location: convertUCodeToLatLon(coord) })
    return
  }

  if (section === 'skill' && action === 'source-miner') {
    const sourcePath = argValue(args, '--source', process.cwd()) || process.cwd()
    const langStr = argValue(args, '--language', '6502') || '6502'
    const lang = langStr.split(',').map(s => s.trim())
    const targetPatterns = (argValue(args, '--patterns', '') || '').split(',').filter(Boolean)
    const excludePatterns = (argValue(args, '--exclude', '') || '').split(',').filter(Boolean)

    const result = sourceMiner({
      source: { type: 'local_path', url: sourcePath, language: lang },
      options: {
        scan_depth: 'full',
        target_patterns: targetPatterns.length > 0 ? targetPatterns : undefined,
        exclude_patterns: excludePatterns.length > 0 ? excludePatterns : undefined,
      },
    })
    printJson(result)
    return
  }

  if (section === 'skill' && action === 'lens-craft') {
    const minerJson = argValue(args, '--miner-report', '') || ''
    const moduleName = argValue(args, '--module', 'lens_extractor') || 'lens_extractor'
    const outputPath = argValue(args, '--output', '') || ''

    if (!minerJson) {
      process.stderr.write('Error: --miner-report required (Source-Miner JSON output)\n')
      process.exitCode = 1
      return
    }

    const report = parseJsonFlag<Parameters<typeof lensCraft>[0]['source_miner_report']>(minerJson, '--miner-report')
    if (report === JSON_PARSE_FAILED) return
    const result = lensCraft({
      source_miner_report: report,
      emulator: { type: '6502', endianness: 'little' },
      output: {
        language: 'python',
        module_name: moduleName,
        path: outputPath || undefined,
      },
    })
    printJson(result)
    return
  }

  if (section === 'skill' && action === 'skin-weaver') {
    const assetsJson = argValue(args, '--assets', '[]') || '[]'
    const palette = argValue(args, '--palette', 'bbc_mode7') || 'bbc_mode7'
    const outputDir = argValue(args, '--output', '') || ''

    const assets = parseJsonFlag<Parameters<typeof skinWeaver>[0]['source_assets']>(assetsJson, '--assets')
    if (assets === JSON_PARSE_FAILED) return
    const result = skinWeaver({
      source_assets: assets,
      target: {
        locale: 'teletext_grid',
        resolution: { cols: 40, rows: 25 },
        palette,
      },
    })

    if (outputDir) {
      const writtenTo = writeSkinManifest(result, outputDir, 'yaml')
      printJson({ ...result, manifest_written_to: writtenTo })
    } else {
      printJson(result)
    }
    return
  }

  if (section === 'skill' && action === 'command-scribe') {
    const minerJson = argValue(args, '--miner-report', '') || ''
    const programName = argValue(args, '--program', 'Unknown') || 'Unknown'
    const programType = (argValue(args, '--type', 'adapt-source') || 'adapt-source') as
      'adapt-source' | 'rewrite' | 'port-c-to-basic' | 'rewrite_inspired_by'

    if (!minerJson) {
      process.stderr.write('Error: --miner-report required (Source-Miner JSON output)\n')
      process.exitCode = 1
      return
    }

    const report = parseJsonFlag<Parameters<typeof commandScribe>[0]['source_miner_report']>(minerJson, '--miner-report')
    if (report === JSON_PARSE_FAILED) return
    const result = commandScribe({
      program_name: programName,
      program_type: programType,
      game_mechanics: { genre: [] },
      source_miner_report: report,
    })
    printJson(result)
    return
  }

  if (section === 'skill' && action === 'inspire-engine') {
    const targetGame = argValue(args, '--game', '') || ''
    const sourcesJson = argValue(args, '--sources', '[]') || '[]'
    const runtime = argValue(args, '--runtime', 'bbc_basic_sdl') || 'bbc_basic_sdl'
    const displayMode = argValue(args, '--display', 'teletext') || 'teletext'

    if (!targetGame) {
      process.stderr.write('Error: --game required (e.g. "Knight Orc", "Apple Panic", "uConstruct")\n')
      process.exitCode = 1
      return
    }

    const sources = parseJsonFlag<Parameters<typeof inspireEngine>[0]['research_sources']>(sourcesJson, '--sources')
    if (sources === JSON_PARSE_FAILED) return
    const result = inspireEngine({
      target_game: targetGame,
      approach: 'rewrite_inspired_by',
      research_sources: sources,
      design_constraints: {
        target_runtime: runtime,
        display_mode: displayMode,
      },
    })
    printJson(result)
    return
  }

  if (section === 'skill' && action === 'ucode-weaver') {
    const gddJson = argValue(args, '--gdd', '') || ''
    const programName = argValue(args, '--program', 'Weaver') || 'Weaver'
    const runtime = argValue(args, '--runtime', 'bbc_basic_sdl') || 'bbc_basic_sdl'
    const displayMode = argValue(args, '--display', 'teletext') || 'teletext'

    if (!gddJson) {
      process.stderr.write('Error: --gdd required (Inspire-Engine GDD JSON output)\n')
      process.exitCode = 1
      return
    }

    const gdd = parseJsonFlag<Parameters<typeof ucodeWeaver>[0]['gdd'] & { game_design_document?: Parameters<typeof ucodeWeaver>[0]['gdd'] }>(gddJson, '--gdd')
    if (gdd === JSON_PARSE_FAILED) return
    const result = ucodeWeaver({
      gdd: gdd.game_design_document ?? gdd,
      program_name: programName,
      runtime,
      display_mode: displayMode,
    })
    printJson({ skill: result.skill, program_name: result.program_name, entry_file: result.entry_file, generated_code: result.generated_code })
    return
  }

  printUsage()
  process.exitCode = 1
}

try {
  main()
} catch (error) {
  process.stderr.write(`${String(error)}\n`)
  process.exitCode = 1
}
