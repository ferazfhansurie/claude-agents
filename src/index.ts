#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { AgentsDB } from "./db/index.js";
import { registerSchema, registerTool } from "./tools/register.js";
import { sessionsSchema, sessionsTool } from "./tools/sessions.js";
import { sendSchema, sendTool } from "./tools/send.js";
import { inboxSchema, inboxTool } from "./tools/inbox.js";
import { shareSchema, shareTool } from "./tools/share.js";
import { recallSchema, recallTool } from "./tools/recall.js";
import { deriveSessionId } from "./identity.js";

const VERSION = "1.0.0";

async function main(): Promise<void> {
  const db = new AgentsDB();

  const server = new McpServer({
    name: "claude-agents",
    version: VERSION,
  });

  server.registerTool(
    "register",
    {
      title: "Register session",
      description:
        "Register the current Claude Code session in the agent mesh so other sessions can see and message you. Call this once at the start of a session, or again whenever your focus changes.",
      inputSchema: registerSchema,
    },
    async (args) => registerTool(db, args),
  );

  server.registerTool(
    "sessions",
    {
      title: "List sessions",
      description:
        "List all registered Claude Code sessions in the mesh — what each is working on, when last seen, and any unread messages.",
      inputSchema: sessionsSchema,
    },
    async (args) => sessionsTool(db, args),
  );

  server.registerTool(
    "send",
    {
      title: "Send message to session",
      description:
        "Send a message to another Claude Code session. Use the target's name or ID. The recipient sees it next time they call `inbox`.",
      inputSchema: sendSchema,
    },
    async (args) => sendTool(db, args),
  );

  server.registerTool(
    "inbox",
    {
      title: "Read inbox",
      description:
        "Read messages addressed to the current session. Returns unread messages by default and marks them read.",
      inputSchema: inboxSchema,
    },
    async (args) => inboxTool(db, args),
  );

  server.registerTool(
    "share",
    {
      title: "Share a fact",
      description:
        "Add a fact to the shared knowledge pool so other sessions can find it. Use scopes (e.g. 'auth', 'deploy', 'wrms-api') to keep things organized.",
      inputSchema: shareSchema,
    },
    async (args) => shareTool(db, args),
  );

  server.registerTool(
    "recall",
    {
      title: "Recall facts",
      description:
        "Search the shared fact pool. Pass a query for full-text search, a scope to filter, or both. Leave query empty to list recent facts.",
      inputSchema: recallSchema,
    },
    async (args) => recallTool(db, args),
  );

  // Touch session on every tool call so liveness is accurate
  // (We do this via the underlying tool wrappers' side effects in register/send/share/inbox.
  // For pure read tools like sessions/recall, we still touch here.)
  const myId = deriveSessionId();
  setInterval(() => {
    try {
      if (db.getSession(myId)) db.touchSession(myId);
    } catch {
      /* db closed, ignore */
    }
  }, 30_000).unref();

  const transport = new StdioServerTransport();
  await server.connect(transport);

  process.on("SIGINT", () => shutdown(db, 0));
  process.on("SIGTERM", () => shutdown(db, 0));
}

function shutdown(db: AgentsDB, code: number): void {
  try {
    db.close();
  } catch {
    /* ignore */
  }
  process.exit(code);
}

main().catch((err) => {
  console.error("[claude-agents] fatal:", err);
  process.exit(1);
});
