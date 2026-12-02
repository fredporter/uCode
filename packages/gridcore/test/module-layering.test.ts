/**
 * Guards GridCore's module layering.
 *
 * Two cycles shipped and no unit suite noticed, because Vitest evaluated modules
 * in a friendlier order than the browser did:
 *
 *  1. layer lattice → teletext interpreter → seed barrel → layer map → lattice.
 *     `LAYER_GRID` was still in its temporal dead zone when `seeds/layer-map`
 *     read it, which blanked the uCode surface in uCore at runtime.
 *  2. runtime bridge → Python process bridge → runtime bridge (types only, but
 *     still a cycle a value import could turn lethal).
 *
 * These tests read the source graph, so the rules hold without a bundler or a
 * running host.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const SRC = fileURLToPath(new URL('../src', import.meta.url))
const LATTICE = path.join('layers', 'layer-grid.ts')
const SEED_BARREL = path.join('seeds', 'index.ts')
const PROCESS_BRIDGE = path.join('bridge', 'python-process-bridge.ts')
const RUNTIME_BRIDGE = path.join('bridge', 'runtime-bridge.ts')

const IMPORT_RE = /(?:^|\n)\s*(?:import|export)[\s\S]*?from\s+["']([^"']+)["']/g

/** Every `.ts` file under `src`, as repo-relative-clean paths. */
function sourceFiles(dir = ''): string[] {
  return readdirSync(path.join(SRC, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = path.join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(rel)
    return entry.name.endsWith('.ts') ? [rel] : []
  })
}

const dependencyCache = new Map<string, string[]>()

/** Relative imports of one source file, resolved to real `.ts` files. */
function depsOf(file: string): string[] {
  const cached = dependencyCache.get(file)
  if (cached) return cached

  const source = readFileSync(path.join(SRC, file), 'utf8')
  const resolved = new Set<string>()
  for (const [, spec] of source.matchAll(IMPORT_RE)) {
    if (!spec.startsWith('.')) continue
    const base = path.normalize(path.join(path.dirname(file), spec))
    for (const candidate of [`${base}.ts`, path.join(base, 'index.ts')]) {
      if (existsSync(path.join(SRC, candidate))) {
        resolved.add(candidate)
        break
      }
    }
  }

  const deps = [...resolved].sort()
  dependencyCache.set(file, deps)
  return deps
}

/** What `entry` reaches, and any cycle it would evaluate into. */
function graphFrom(entry: string): { reachable: Set<string>, cycles: string[][] } {
  const reachable = new Set<string>()
  const cycles: string[][] = []
  const stack: string[] = []

  const visit = (file: string) => {
    if (stack.includes(file)) {
      cycles.push([...stack.slice(stack.indexOf(file)), file])
      return
    }
    if (reachable.has(file)) return
    reachable.add(file)
    stack.push(file)
    for (const dep of depsOf(file)) visit(dep)
    stack.pop()
  }

  visit(entry)
  return { reachable, cycles }
}

describe('module layering', () => {
  it('evaluates the whole source graph without an import cycle', () => {
    const found = new Map<string, string[]>()
    for (const file of sourceFiles()) {
      for (const cycle of graphFrom(file).cycles) {
        found.set([...cycle].sort().join(' -> '), cycle)
      }
    }
    expect([...found.values()]).toEqual([])
  })

  it('keeps the layer lattice clear of the seed barrel and the teletext interpreter', () => {
    const { cycles, reachable } = graphFrom(LATTICE)

    expect(cycles).toEqual([])
    // The seed barrel re-exports layer-map, which reads LAYER_GRID back.
    expect(reachable.has(SEED_BARREL)).toBe(false)
    // The interpreter is measured, not imported; page geometry is the leaf.
    expect(reachable.has(path.join('teletext', 'teletext-surface.ts'))).toBe(false)
    expect(reachable.has(path.join('teletext', 'page.ts'))).toBe(true)
  })

  it('keeps the Python process bridge independent of the runtime bridge', () => {
    const { reachable } = graphFrom(PROCESS_BRIDGE)

    expect(reachable.has(RUNTIME_BRIDGE)).toBe(false)
    expect(reachable.has(path.join('bridge', 'types.ts'))).toBe(true)
  })
})
