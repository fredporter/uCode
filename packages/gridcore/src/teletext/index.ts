// Block graphics (existing)
export { createEmptyBlock2x3 } from './block2x3'
export type { Block2x3 } from './block2x3'
export { blockToPattern, calculateMosaicBlock, patternToBlock } from './mosaic'

// Teletext control codes + interpreter
export * from './control'

// Teletext surface (new)
export { DEFAULT_TELETEXT_COLS, DEFAULT_TELETEXT_ROWS, TeletextSurface } from './teletext-surface'
export type {
    FastTextLink, PageLoader, TeletextPage, TeletextSurfaceOptions
} from './teletext-surface'

// Teletext page geometry (reading/wide/classic profiles)
export { DEFAULT_TELETEXT_PROFILE, TELETEXT_PROFILES, fasttextSegments, teletextGeometry } from './page'
export type { TeletextGeometry, TeletextProfile } from './page'

// Reader teletext model (E1: extracted from UCodeSurface.vue)
// This is the Ceefax-style vault reader model (ReaderTeletextPage, builders, renderers)
export * from './reader-model'
export * from './reader-interaction'
export * from './reader-state'
export * from './graphics'
export * from './reader-renderer'

// Page provider (new)
export { TeletextPageProvider } from './page-provider'
export type { CourseRegistry, FeedCourse, FeedLesson, VaultConfig } from './page-provider'

// After Hours collection — pages exported by the uCodePlus engine as layer JSON
export {
  AFTER_HOURS_INDEX_PAGE,
  AfterHoursProvider,
  composeAfterHoursRows,
  composePageLoaders,
  loadAfterHoursEdition,
  overlappingPages,
} from './after-hours'
export type {
  AfterHoursCell,
  AfterHoursEdition,
  AfterHoursLayer,
  AfterHoursManifest,
  AfterHoursPageEntry,
  AfterHoursPlacedCell,
} from './after-hours'

// Software Library catalogue snapshot (Sonic depot/catalogue producer)
export { countByStatus, emptyLibrarySnapshot, formatBytes } from './library-catalogue'
export type {
  CapsuleKind,
  DepotSummary,
  LibraryCapsule,
  LibraryEdition,
  LibrarySnapshot,
  LibraryStatus,
  LibraryTitle,
} from './library-catalogue'

// Book-spread reader (classic 40x25 side-by-side, flip like a book)
export * from "./spread";
