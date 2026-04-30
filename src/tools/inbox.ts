import { z } from "zod";
import type { AgentsDB } from "../db/index.js";
import { deriveSessionId } from "../identity.js";
import { formatInbox } from "../format.js";

export const inboxSchema = {
  unread_only: z
    .boolean()
    .optional()
    .default(true)
    .describe("Only return messages that haven't been read yet."),
  limit: z
    .number()
    .int()
    .positive()
    .max(200)
    .optional()
    .default(50)
    .describe("Max number of messages to return."),
  mark_read: z
    .boolean()
    .optional()
    .default(true)
    .describe("Mark returned messages as read."),
};

export function inboxTool(
  db: AgentsDB,
  args: { unread_only?: boolean; limit?: number; mark_read?: boolean },
) {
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

  const messages = db.getInbox(myId, {
    unreadOnly: args.unread_only ?? true,
    limit: args.limit ?? 50,
  });

  if (messages.length === 0) {
    return {
      content: [
        {
          type: "text" as const,
          text: "Inbox is empty.",
        },
      ],
    };
  }

  if (args.mark_read ?? true) {
    db.markRead(messages.map((m) => m.id));
  }

  // Resolve sender names for the formatter
  const senderNames = new Map<string, string>();
  for (const msg of messages) {
    if (!senderNames.has(msg.from_session)) {
      const sender = db.getSession(msg.from_session);
      senderNames.set(msg.from_session, sender?.name ?? msg.from_session);
    }
  }

  return {
    content: [
      {
        type: "text" as const,
        text: formatInbox(messages, senderNames),
      },
    ],
  };
}
