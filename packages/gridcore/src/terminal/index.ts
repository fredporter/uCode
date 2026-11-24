export { TerminalSurface } from './terminal-surface'
export * from './ansi'
export { createSonicCommandHandler, isSonicCommand } from './sonic-commands'
export type {
  SonicBridge,
  SonicCapsuleSummary,
  SonicDepotStatus,
  SonicVerifyResult,
} from './sonic-commands'
export type {
  TerminalSurfaceOptions,
  OutputLine,
  CommandHandler,
} from './terminal-surface'