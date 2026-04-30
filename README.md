# claude-agents

> A coordination layer for multiple Claude Code sessions. Let your agents talk to each other, share context, and hand off work — all from local SQLite.

[![npm](https://img.shields.io/npm/v/claude-agents.svg)](https://www.npmjs.com/package/claude-agents)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![node](https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg)](https://nodejs.org/)

If you run more than one Claude Code session at a time, you've felt this:

- session A finds a schema bug. session B is editing the same schema. neither knows.
- you tell session C something important. ten minutes later, session D needs to know it. you copy-paste.
- you have six terminals open. you can't remember which one was working on what.

`claude-agents` is the missing layer. Your sessions register themselves, see each other live, send messages, and share facts that survive across the whole mesh.

Nothing leaves your machine. One SQLite file. Six tools.

---

## Install

```bash
npm install -g claude-agents
```

Or run with `npx` (no global install):

```bash
npx claude-agents
```

---

## Add to Claude Code (CLI)

This is where the tool shines. Each `claude` command spawns its own process, so each session gets a unique identity.

```bash
claude mcp add claude-agents --scope user -- npx -y claude-agents
```

Restart your Claude Code session and the six tools are available. You don't need to call `register` first — any tool call auto-registers your session with the current directory name. Use `register` later if you want to set a custom name or update what you're working on.

## Add to Claude Desktop

Edit your Claude Desktop config:

- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`

Add this entry:

```json
{
  "mcpServers": {
    "claude-agents": {
      "command": "npx",
      "args": ["-y", "claude-agents"]
    }
  }
}
```

**Caveat for Desktop users:** the Claude Desktop app runs as a single process, so all your chats share one session identity by default. To get separate identities per chat, manually call `register` with a different name in each chat (e.g. `register me as project-alpha, working on X`).

The tool's primary use case is the Claude Code CLI multi-session workflow.

## No registration needed

You don't have to call `register` first. As soon as any tool runs (`sessions`, `inbox`, `share`, etc.), your session auto-registers using the current directory name. Call `register` explicitly when you want to:

- Set a more descriptive name
- Update what you're working on
- Switch focus mid-session

---

## The 6 tools

| Tool       | What it does                                                                |
| ---------- | --------------------------------------------------------------------------- |
| `register` | Register the current session in the mesh. Tell others what you're doing.    |
| `sessions` | List every active session and what each is working on.                      |
| `send`     | Send a message to another session by name or id.                            |
| `inbox`    | Read messages addressed to you. Marks them read.                            |
| `share`    | Add a fact to the shared knowledge pool, organized by scope.                |
| `recall`   | Search the shared pool. Full-text search across everything every session knows. |

---

## How it actually feels

In session A (working on the API):

```
> register me as wrms-api, working on FVA-118 face recognition
✓ Registered as wrms-api

> share scope:auth fact: vendor login now requires FR for any withdraw > RM500
✓ Shared in scope 'auth' (#3)

> send to vendor-app: heads up — i changed the /withdraw endpoint to expect a face_token field
✓ Sent to vendor-app
```

In session B (working on the Flutter app), 30 seconds later:

```
> inbox
1 message

  from wrms-api · 30s ago
    heads up — i changed the /withdraw endpoint to expect a face_token field

> recall auth
1 fact

  [auth] vendor login now requires FR for any withdraw > RM500
     — wrms-api · 1m ago
```

Two sessions. One source of truth. Zero copy-paste.

---

## How it works

- Every session that connects to the MCP server gets a stable id derived from `cwd + parent process id`. Same Claude window, same id. New window, new id.
- Sessions, messages, and facts live in a single SQLite file at `~/.claude-agents/agents.db`.
- Facts use SQLite FTS5 for fast prefix search — `recall "deploy"` matches `deployed`, `deployment`, `deploys`.
- Sessions auto-expire to `idle` after 5 minutes of silence and `ended` after 1 hour.
- All read paths are local. Nothing phones home.

---

## Configuration

Every option has a sane default. Override with environment variables:

| Variable               | Default                | Notes                                           |
| ---------------------- | ---------------------- | ----------------------------------------------- |
| `CLAUDE_AGENTS_HOME`   | `~/.claude-agents`     | Directory for the SQLite database.              |

---

## Tool reference

### `register`

Register the current session. Call this at the start of a session, or again whenever your focus changes (the `working_on` field updates).

```ts
{
  name?: string;        // defaults to current directory name
  working_on: string;   // what you're doing right now
}
```

### `sessions`

List all sessions in the mesh.

```ts
{
  include_idle?: boolean;  // default true
}
```

### `send`

Send a message to another session by name or id.

```ts
{
  to: string;       // session name or id
  message: string;  // up to 4000 chars
}
```

### `inbox`

Read messages addressed to the current session.

```ts
{
  unread_only?: boolean;  // default true
  limit?: number;         // default 50, max 200
  mark_read?: boolean;    // default true
}
```

### `share`

Add a fact to the shared pool, scoped by topic.

```ts
{
  scope: string;  // e.g. 'auth', 'deploy', 'wrms-api'
  fact: string;   // up to 2000 chars, self-contained
}
```

### `recall`

Search the shared pool.

```ts
{
  query?: string;   // empty = list recent
  scope?: string;   // optional filter
  limit?: number;   // default 20, max 100
}
```

---

## Why this exists

If you've felt the pain of running multiple Claude Code sessions, you already get it. If you haven't yet, you will.

The model that fits how Claude Code is being used in 2026 isn't "one agent per task." It's a swarm of sessions, each focused on its slice, all sharing the same picture of the codebase. That swarm needs a backbone.

This is that backbone. Open. Local. Six tools.

---

## Roadmap

- [ ] `subscribe` — open a stream so sessions can react to messages without polling
- [ ] `handoff` — atomically pass a session's context to another session
- [ ] `pin` — mark a fact as canonical so it ranks first in recall
- [ ] Cross-machine mesh via optional remote sync (still local-first)

PRs welcome.

---

## License

MIT — see [LICENSE](LICENSE).

---

Built by [Adletic](https://adleticagency.com). Same team behind [`claude-whatsapp-mcp`](https://github.com/ferazfhansurie/claude-whatsapp-mcp) and [AIOS](https://github.com/ferazfhansurie/aios).
