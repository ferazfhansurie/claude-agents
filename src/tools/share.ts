import { z } from "zod";
import type { AgentsDB } from "../db/index.js";
import { deriveSessionId } from "../identity.js";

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
  const myId = deriveSessionId();
  const me = db.getSession(myId);

  if (!me) {
    return {
      isError: true,
      content: [
        {
          type: "text" as const,
          text: "This session is not registered. Call `register` first.",
        },
      ],
    };
  }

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
