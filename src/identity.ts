import { createHash } from "node:crypto";
import { basename } from "node:path";

/**
 * Each Claude Code instance gets a stable session ID derived from:
 *   - process working directory (cwd)
 *   - parent process PID (which is the Claude CLI process)
 *
 * This means a single Claude session in a directory keeps the same ID across MCP tool calls,
 * but spawning a new Claude session creates a fresh identity.
 */
export function deriveSessionId(): string {
  const cwd = process.cwd();
  const parentPid = process.ppid ?? process.pid;
  return createHash("sha256")
    .update(`${cwd}::${parentPid}`)
    .digest("hex")
    .slice(0, 12);
}

export function defaultSessionName(): string {
  return basename(process.cwd());
}

export function currentCwd(): string {
  return process.cwd();
}

export function currentPid(): number {
  return process.ppid ?? process.pid;
}
