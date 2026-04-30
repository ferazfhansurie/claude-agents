import { z } from "zod";
import type { AgentsDB } from "../db/index.js";
import { deriveSessionId } from "../identity.js";
import { formatSessionList } from "../format.js";

export const sessionsSchema = {
  include_idle: z
    .boolean()
    .optional()
    .default(true)
    .describe("Include sessions that haven't been seen in the last 5 minutes."),
};

export function sessionsTool(db: AgentsDB, args: { include_idle?: boolean }) {
  const includeIdle = args.include_idle ?? true;
  const myId = deriveSessionId();
  const all = db.listSessions();
  const filtered = includeIdle ? all : all.filter((s) => s.status === "active");

  if (filtered.length === 0) {
    return {
      content: [
        {
          type: "text" as const,
          text: "No active sessions. Use `register` to register this session first.",
        },
      ],
    };
  }

  return {
    content: [
      {
        type: "text" as const,
        text: formatSessionList(filtered, myId),
      },
    ],
  };
}
