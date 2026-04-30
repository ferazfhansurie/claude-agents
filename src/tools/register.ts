import { z } from "zod";
import type { AgentsDB } from "../db/index.js";
import {
  currentCwd,
  currentPid,
  defaultSessionName,
  deriveSessionId,
} from "../identity.js";
import { formatSession } from "../format.js";

export const registerSchema = {
  name: z
    .string()
    .min(1)
    .max(64)
    .optional()
    .describe(
      "A short, human-readable name for this session (e.g. 'wrms-api', 'vendor-app'). Defaults to current directory name.",
    ),
  working_on: z
    .string()
    .min(1)
    .max(500)
    .describe(
      "What this session is working on right now (e.g. 'FVA-118 face recognition', 'fixing prod auth bug').",
    ),
};

export function registerTool(db: AgentsDB, args: { name?: string; working_on: string }) {
  const id = deriveSessionId();
  const name = args.name ?? defaultSessionName();

  const session = db.upsertSession({
    id,
    name,
    working_on: args.working_on,
    cwd: currentCwd(),
    pid: currentPid(),
  });

  return {
    content: [
      {
        type: "text" as const,
        text: `✓ Registered as ${session.name} (${session.id})\n\n${formatSession(session)}`,
      },
    ],
  };
}
