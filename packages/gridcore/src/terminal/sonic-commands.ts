/**
 * SONIC commands for the GridCore terminal.
 *
 * The handler is a bounded adapter: it recognises a small allowlist of
 * `SONIC ...` verbs, validates every identifier, and delegates to an injected
 * SonicBridge. It never shells out, never accepts paths, and returns [] for
 * non-SONIC input so it can be composed with another handler.
 */

import type { OutputLine } from "./terminal-surface";

export interface SonicCapsuleSummary {
  id: string;
  version: string;
  status: string;
  bytes: number;
  verified: boolean;
}

export interface SonicDepotStatus {
  root: string;
  artifacts: number;
  retainedBytes: number;
  reclaimableBytes: number;
}

export interface SonicVerifyResult {
  id: string;
  healthy: boolean;
  sha256?: string;
  message?: string;
}

export interface SonicBridge {
  depotStatus(): Promise<SonicDepotStatus>;
  listCapsules(): Promise<SonicCapsuleSummary[]>;
  verifyCapsule(id: string): Promise<SonicVerifyResult>;
}

const ID_PATTERN = /^[a-z0-9][a-z0-9._-]{0,63}$/;

const HELP = [
  "SONIC — depot and capsule commands",
  "  SONIC DEPOT STATUS        depot root, retained and reclaimable size",
  "  SONIC CAPSULE LIST        catalogued capsules and editions",
  "  SONIC CAPSULE VERIFY <id> verify a retained capsule",
  "  SONIC HELP                this list",
];

function line(text: string, role: OutputLine["role"] = "output"): OutputLine {
  return { text, role };
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isSonicCommand(input: string): boolean {
  return /^SONIC(\s|$)/i.test(input.trim());
}

export function createSonicCommandHandler(
  bridge: SonicBridge,
): (input: string) => Promise<OutputLine[]> {
  return async (input: string): Promise<OutputLine[]> => {
    const text = input.trim();
    if (!isSonicCommand(text)) return [];

    const parts = text.split(/\s+/);
    const verb = (parts[1] ?? "HELP").toUpperCase();

    if (verb === "HELP") return HELP.map((item) => line(item));

    if (verb === "DEPOT") {
      const action = (parts[2] ?? "STATUS").toUpperCase();
      if (action !== "STATUS" || parts.length > 3) {
        return [line("Usage: SONIC DEPOT STATUS", "error")];
      }
      try {
        const status = await bridge.depotStatus();
        return [
          line(`Depot:       ${status.root}`),
          line(`Artifacts:   ${status.artifacts}`),
          line(`Retained:    ${formatBytes(status.retainedBytes)}`),
          line(`Reclaimable: ${formatBytes(status.reclaimableBytes)}`),
        ];
      } catch (err) {
        return [line(`Sonic depot unavailable: ${String(err)}`, "error")];
      }
    }

    if (verb === "CAPSULE") {
      const action = (parts[2] ?? "LIST").toUpperCase();

      if (action === "LIST" && parts.length === 3) {
        try {
          const capsules = await bridge.listCapsules();
          if (capsules.length === 0) {
            return [line("No capsules catalogued.")];
          }
          const rows = capsules.map((capsule) => {
            const mark = capsule.verified ? "*" : "!";
            return line(
              `  ${mark} ${capsule.id} ${capsule.version} [${capsule.status}] ${formatBytes(capsule.bytes)}`,
            );
          });
          return [line(`Capsules (${capsules.length}):`), ...rows];
        } catch (err) {
          return [line(`Sonic capsule list unavailable: ${String(err)}`, "error")];
        }
      }

      if (action === "VERIFY") {
        if (parts.length !== 4) {
          return [line("Usage: SONIC CAPSULE VERIFY <id>", "error")];
        }
        const id = parts[3];
        if (!ID_PATTERN.test(id)) {
          return [line("Invalid capsule id; use a-z, 0-9, dot, dash or underscore.", "error")];
        }
        try {
          const result = await bridge.verifyCapsule(id);
          const state = result.healthy ? "OK" : "FAILED";
          return [
            line(`Capsule ${result.id}: ${state}`),
            line(result.sha256 ? `SHA-256: ${result.sha256}` : "SHA-256: not recorded"),
            ...(result.message ? [line(result.message)] : []),
          ];
        } catch (err) {
          return [line(`Sonic verify unavailable: ${String(err)}`, "error")];
        }
      }

      return [line("Usage: SONIC CAPSULE LIST | SONIC CAPSULE VERIFY <id>", "error")];
    }

    return [line(`Unknown SONIC command: ${verb}`, "error"), ...HELP.slice(0, 1).map((item) => line(item))];
  };
}
