import { z } from "zod";
import type { AgentsDB } from "../db/index.js";
import { ensureSession } from "../auto-register.js";
import { formatFacts } from "../format.js";

export const recallSchema = {
  query: z
    .string()
    .optional()
    .describe(
      "Search terms. Leave empty to list recent facts. Supports prefix matching across scope and fact text.",
    ),
  scope: z
    .string()
    .optional()
    .describe("Filter by scope (e.g. 'auth', 'deploy', 'wrms-api')."),
  limit: z
    .number()
    .int()
    .positive()
    .max(100)
    .optional()
    .default(20)
    .describe("Max number of facts to return."),
};

export function recallTool(
  db: AgentsDB,
  args: { query?: string; scope?: string; limit?: number },
) {
  ensureSession(db);

  const limit = args.limit ?? 20;
  const facts = args.query
    ? db.queryFacts(args.query, { scope: args.scope, limit })
    : args.scope
      ? db.listFactsByScope(args.scope, limit)
      : db.queryFacts("", { limit });

  if (facts.length === 0) {
    const reason = args.query
      ? `No facts matched '${args.query}'.`
      : args.scope
        ? `No facts in scope '${args.scope}'.`
        : "No facts shared yet. Use `share` to add one.";
    return {
      content: [{ type: "text" as const, text: reason }],
    };
  }

  const sessionNames = new Map<string, string>();
  for (const fact of facts) {
    if (!sessionNames.has(fact.session_id)) {
      const session = db.getSession(fact.session_id);
      sessionNames.set(fact.session_id, session?.name ?? fact.session_id);
    }
  }

  return {
    content: [
      {
        type: "text" as const,
        text: formatFacts(facts, sessionNames),
      },
    ],
  };
}
