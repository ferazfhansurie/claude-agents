import { z } from "zod";
import type { AgentsDB } from "../db/index.js";
import { deriveSessionId } from "../identity.js";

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
  const fromId = deriveSessionId();
  const fromSession = db.getSession(fromId);

  if (!fromSession) {
    return {
      isError: true,
      content: [
        {
          type: "text" as const,
          text: "This session is not registered. Call `register` first so other sessions can identify you.",
        },
      ],
    };
  }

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
