/**
 * Host commands for the uCode prompt.
 *
 * Ownership rule: a line typed at the idle interpreter prompt belongs to the
 * host when it matches one of these verbs, and to the interpreter otherwise.
 * Native BASIC verbs (RUN, LOAD, LIST, SAVE, numbered lines) and anything a
 * running program is waiting to read never reach this module.
 *
 * This module is the single grammar. Hosts implement the actions; nothing else
 * parses the verbs.
 */

export type HostCommand =
  | { kind: "library.list" }
  | { kind: "library.run"; titleId: string }
  | { kind: "teletext.open"; page: number }
  | { kind: "sonic"; line: string }
  | { kind: "help" }

const TITLE_ID_PATTERN = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const TELETEXT_PAGE_PATTERN = /^\d{3}$/;

export const HOST_COMMAND_HELP = [
  "uCode host commands",
  "  HELP                      show this help and language reference",
  "  LIBRARY.LIST              catalogued editions and their status",
  "  LIBRARY.RUN <id>          launch a verified edition",
  "  TELETEXT.OPEN <page>      open a Teletext page by number",
  "  SONIC DEPOT STATUS        depot root, retained size and artifacts",
];

/** Parse a submitted line as a host command, or return null for the interpreter. */
export function parseHostCommand(line: string): HostCommand | null {
  const text = line.trim();
  if (!text) return null;
  const parts = text.split(/\s+/);
  const verb = parts[0].toUpperCase();

  if (verb === "HELP") {
    return parts.length === 1 ? { kind: "help" } : null;
  }

  if (verb === "LIBRARY.LIST") {
    return parts.length === 1 ? { kind: "library.list" } : null;
  }

  if (verb === "LIBRARY.RUN") {
    if (parts.length !== 2) return null;
    const titleId = parts[1].toLowerCase();
    return TITLE_ID_PATTERN.test(titleId) ? { kind: "library.run", titleId } : null;
  }

  if (verb === "TELETEXT.OPEN") {
    if (parts.length !== 2 || !TELETEXT_PAGE_PATTERN.test(parts[1])) return null;
    const page = Number(parts[1]);
    return page >= 100 && page <= 899 ? { kind: "teletext.open", page } : null;
  }

  if (verb === "SONIC") {
    return { kind: "sonic", line: text };
  }

  return null;
}

export function isHostCommand(line: string): boolean {
  return parseHostCommand(line) !== null;
}
