export { TerminalSurface } from './terminal-surface'
export * from './ansi'
export { createSonicCommandHandler, isSonicCommand } from './sonic-commands'
export {
  HOST_COMMAND_HELP,
  completeHostCommand,
  hostCommandError,
  isHostCommand,
  parseHostCommand,
} from './host-commands'
export type { HostCommand } from './host-commands'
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