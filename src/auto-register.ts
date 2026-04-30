import type { AgentsDB } from "./db/index.js";
import {
  currentCwd,
  currentPid,
  defaultSessionName,
  deriveSessionId,
} from "./identity.js";

/**
 * Ensure the current session exists in the DB. Called by every non-register tool
 * so users don't have to remember to call `register` first.
 *
 * If the session is already registered, this is a no-op (just touches last_seen).
 * If not, it auto-registers with sensible defaults (cwd basename + "active").
 */
export function ensureSession(db: AgentsDB): string {
  const id = deriveSessionId();
  const existing = db.getSession(id);

  if (existing) {
    db.touchSession(id);
    return id;
  }

  db.upsertSession({
    id,
    name: defaultSessionName(),
    working_on: "active",
    cwd: currentCwd(),
    pid: currentPid(),
  });

  return id;
}
