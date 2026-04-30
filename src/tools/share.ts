import { z } from "zod";
import type { AgentsDB } from "../db/index.js";
import { ensureSession } from "../auto-register.js";

export const shareSchema = {
  scope: z
    .string()
    .min(1)
    .max(64)
    .describe(
      "Topic or area this fact belongs to (e.g. 'auth', 'deploy', 'wrms-api'). Use it to organize knowledge.",
    ),
  fact: z
    .string()
    .min(1)
    .max(2000)
    .describe(
      "The fact to share. Be specific and self-contained — other sessions will read this without your context.",
    ),
};

export function shareTool(db: AgentsDB, args: { scope: string; fact: string }) {
  const myId = ensureSession(db);

  const fact = db.addFact({
    scope: args.scope,
    fact: args.fact,
    sessionId: myId,
  });

  return {
    content: [
      {
        type: "text" as const,
        text: `✓ Shared in scope '${fact.scope}' (#${fact.id}). Other sessions can find this with \`recall\`.`,
      },
    ],
  };
}
