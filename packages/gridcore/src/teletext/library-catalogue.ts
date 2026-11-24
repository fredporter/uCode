/**
 * Software Library catalogue snapshot for the teletext library pages.
 *
 * Mirrors the `ucode-library/1` record in docs/SOFTWARE_LIBRARY_CAPSULE_SPEC.md:
 * a Title owns Editions, and an Edition references Runtime Capsules and media.
 * The snapshot is supplied by the host (Sonic depot/catalogue) and never read
 * from disk here, so the pages stay pure and testable.
 */

export type LibraryStatus =
  | 'research'
  | 'configured'
  | 'verified'
  | 'enhanced'
  | 'release'

export type CapsuleKind = 'capsule' | 'installer' | 'image' | 'package' | 'edition'

export interface LibraryCapsule {
  /** Stable depot artifact or capsule id. */
  id: string
  kind: CapsuleKind
  version: string
  /** Full SHA-256 when known; rendered abbreviated. */
  sha256?: string
  bytes: number
  /** Present in the depot and hash-verified at its destination. */
  verified: boolean
}

export interface LibraryEdition {
  id: string
  treatment: 'authentic' | 'enhanced' | 'adapted'
  status: LibraryStatus
  mediaPolicy: 'bundled' | 'user-supplied'
  capsules: LibraryCapsule[]
}

export interface LibraryTitle {
  id: string
  title: string
  summary: string
  provenance: 'upstream' | 'ecosystem' | 'user-media'
  editions: LibraryEdition[]
}

export interface DepotSummary {
  root: string
  retainedBytes: number
  reclaimableBytes: number
}

export interface LibrarySnapshot {
  schema: 'ucode-library/1'
  generatedAt: string
  titles: LibraryTitle[]
  depot?: DepotSummary
}

export function emptyLibrarySnapshot(): LibrarySnapshot {
  return { schema: 'ucode-library/1', generatedAt: '', titles: [] }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${Math.round(bytes)} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`
}

export function countByStatus(titles: LibraryTitle[]): Partial<Record<LibraryStatus, number>> {
  const counts: Partial<Record<LibraryStatus, number>> = {}
  for (const title of titles) {
    for (const edition of title.editions) {
      counts[edition.status] = (counts[edition.status] ?? 0) + 1
    }
  }
  return counts
}
