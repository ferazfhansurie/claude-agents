import { z } from "zod";
import type { AgentsDB } from "../db/index.js";
import { ensureSession } from "../auto-register.js";

export const sendSchema = {
  to: z
    .string()
    .min(1)
    .describe("Target session — accepts a session name (e.g. 'wrms-api') or session ID."),
  message: z
    .string()
    .min(1)
    .max(4000)
    .describe("The message body to send to the target session."),
};

export function sendTool(db: AgentsDB, args: { to: string; message: string }) {
  const fromId = ensureSession(db);

  const target = resolveTarget(db, args.to);
  if (!target) {
    return {
      isError: true,
      content: [
        {
          type: "text" as const,
          text: `No session found matching '${args.to}'. Use \`sessions\` to list registered sessions.`,
        },
      ],
    };
  }

  if (target.id === fromId) {
    return {
      isError: true,
      content: [
        {
          type: "text" as const,
          text: "Cannot send a message to yourself.",
        },
      ],
    };
  }

  const message = db.postMessage({
    from: fromId,
    to: target.id,
    body: args.message,
  });

  return {
    content: [
      {
        type: "text" as const,
        text: `✓ Sent to ${target.name} (${target.id})\nmessage #${message.id} delivered.`,
      },
    ],
  };
}

function resolveTarget(db: AgentsDB, identifier: string) {
  return db.getSession(identifier) ?? db.getSessionByName(identifier);
}
