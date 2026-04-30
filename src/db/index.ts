import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import type { Fact, Message, Session, SessionWithStats } from "./types.js";

const IDLE_THRESHOLD_MS = 5 * 60 * 1000; // 5 min
const ENDED_THRESHOLD_MS = 60 * 60 * 1000; // 1 hour

export class AgentsDB {
  private db: Database.Database;

  constructor(dbPath?: string) {
    const path = dbPath ?? defaultDbPath();
    mkdirSync(dirname(path), { recursive: true });
    this.db = new Database(path);
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("foreign_keys = ON");
    this.migrate();
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        working_on TEXT NOT NULL,
        cwd TEXT NOT NULL,
        pid INTEGER,
        created_at INTEGER NOT NULL,
        last_seen_at INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'active'
      );

      CREATE INDEX IF NOT EXISTS idx_sessions_name ON sessions(name);
      CREATE INDEX IF NOT EXISTS idx_sessions_status ON sessions(status);

      CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        from_session TEXT NOT NULL,
        to_session TEXT NOT NULL,
        body TEXT NOT NULL,
        read_at INTEGER,
        created_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_messages_to ON messages(to_session, read_at);
      CREATE INDEX IF NOT EXISTS idx_messages_from ON messages(from_session);

      CREATE TABLE IF NOT EXISTS facts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        scope TEXT NOT NULL,
        fact TEXT NOT NULL,
        session_id TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_facts_scope ON facts(scope);
      CREATE INDEX IF NOT EXISTS idx_facts_session ON facts(session_id);

      CREATE VIRTUAL TABLE IF NOT EXISTS facts_fts USING fts5(
        scope, fact, content='facts', content_rowid='id'
      );

      CREATE TRIGGER IF NOT EXISTS facts_ai AFTER INSERT ON facts BEGIN
        INSERT INTO facts_fts(rowid, scope, fact) VALUES (new.id, new.scope, new.fact);
      END;

      CREATE TRIGGER IF NOT EXISTS facts_ad AFTER DELETE ON facts BEGIN
        INSERT INTO facts_fts(facts_fts, rowid, scope, fact) VALUES('delete', old.id, old.scope, old.fact);
      END;
    `);
  }

  // -------- Sessions --------

  upsertSession(input: {
    id: string;
    name: string;
    working_on: string;
    cwd: string;
    pid: number | null;
  }): Session {
    const now = Date.now();
    const existing = this.getSession(input.id);

    if (existing) {
      this.db
        .prepare(
          `UPDATE sessions
           SET name = ?, working_on = ?, cwd = ?, pid = ?, last_seen_at = ?, status = 'active'
           WHERE id = ?`,
        )
        .run(input.name, input.working_on, input.cwd, input.pid, now, input.id);
    } else {
      this.db
        .prepare(
          `INSERT INTO sessions (id, name, working_on, cwd, pid, created_at, last_seen_at, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
        )
        .run(input.id, input.name, input.working_on, input.cwd, input.pid, now, now);
    }

    return this.getSession(input.id)!;
  }

  touchSession(id: string): void {
    this.db
      .prepare(`UPDATE sessions SET last_seen_at = ?, status = 'active' WHERE id = ?`)
      .run(Date.now(), id);
  }

  getSession(id: string): Session | undefined {
    return this.db.prepare(`SELECT * FROM sessions WHERE id = ?`).get(id) as
      | Session
      | undefined;
  }

  getSessionByName(name: string): Session | undefined {
    return this.db
      .prepare(`SELECT * FROM sessions WHERE name = ? ORDER BY last_seen_at DESC LIMIT 1`)
      .get(name) as Session | undefined;
  }

  listSessions(): SessionWithStats[] {
    this.refreshStatuses();
    const rows = this.db
      .prepare(
        `SELECT s.*,
                (SELECT COUNT(*) FROM messages m WHERE m.to_session = s.id AND m.read_at IS NULL) AS unread_count
         FROM sessions s
         WHERE s.status != 'ended'
         ORDER BY s.last_seen_at DESC`,
      )
      .all() as SessionWithStats[];
    return rows;
  }

  endSession(id: string): void {
    this.db.prepare(`UPDATE sessions SET status = 'ended' WHERE id = ?`).run(id);
  }

  private refreshStatuses(): void {
    const now = Date.now();
    this.db
      .prepare(
        `UPDATE sessions
         SET status = 'idle'
         WHERE status = 'active' AND last_seen_at < ?`,
      )
      .run(now - IDLE_THRESHOLD_MS);

    this.db
      .prepare(
        `UPDATE sessions
         SET status = 'ended'
         WHERE status != 'ended' AND last_seen_at < ?`,
      )
      .run(now - ENDED_THRESHOLD_MS);
  }

  // -------- Messages --------

  postMessage(input: { from: string; to: string; body: string }): Message {
    const now = Date.now();
    const result = this.db
      .prepare(
        `INSERT INTO messages (from_session, to_session, body, created_at)
         VALUES (?, ?, ?, ?)`,
      )
      .run(input.from, input.to, input.body, now);

    return this.db
      .prepare(`SELECT * FROM messages WHERE id = ?`)
      .get(result.lastInsertRowid) as Message;
  }

  getInbox(sessionId: string, options: { unreadOnly?: boolean; limit?: number } = {}): Message[] {
    const limit = options.limit ?? 50;
    const where = options.unreadOnly ? "AND read_at IS NULL" : "";
    return this.db
      .prepare(
        `SELECT * FROM messages
         WHERE to_session = ? ${where}
         ORDER BY created_at DESC
         LIMIT ?`,
      )
      .all(sessionId, limit) as Message[];
  }

  markRead(messageIds: number[]): number {
    if (messageIds.length === 0) return 0;
    const now = Date.now();
    const placeholders = messageIds.map(() => "?").join(",");
    const result = this.db
      .prepare(
        `UPDATE messages
         SET read_at = ?
         WHERE id IN (${placeholders}) AND read_at IS NULL`,
      )
      .run(now, ...messageIds);
    return result.changes;
  }

  // -------- Facts --------

  addFact(input: { scope: string; fact: string; sessionId: string }): Fact {
    const now = Date.now();
    const result = this.db
      .prepare(
        `INSERT INTO facts (scope, fact, session_id, created_at)
         VALUES (?, ?, ?, ?)`,
      )
      .run(input.scope, input.fact, input.sessionId, now);
    return this.db
      .prepare(`SELECT * FROM facts WHERE id = ?`)
      .get(result.lastInsertRowid) as Fact;
  }

  queryFacts(query: string, options: { scope?: string; limit?: number } = {}): Fact[] {
    const limit = options.limit ?? 20;
    const trimmed = query.trim();

    if (!trimmed) {
      const where = options.scope ? "WHERE scope = ?" : "";
      const params = options.scope ? [options.scope, limit] : [limit];
      return this.db
        .prepare(
          `SELECT * FROM facts ${where} ORDER BY created_at DESC LIMIT ?`,
        )
        .all(...params) as Fact[];
    }

    const ftsQuery = sanitizeFtsQuery(trimmed);
    const where = options.scope ? "AND f.scope = ?" : "";
    const params = options.scope ? [ftsQuery, options.scope, limit] : [ftsQuery, limit];

    return this.db
      .prepare(
        `SELECT f.* FROM facts f
         JOIN facts_fts ON f.id = facts_fts.rowid
         WHERE facts_fts MATCH ? ${where}
         ORDER BY rank
         LIMIT ?`,
      )
      .all(...params) as Fact[];
  }

  listFactsByScope(scope: string, limit = 50): Fact[] {
    return this.db
      .prepare(
        `SELECT * FROM facts WHERE scope = ? ORDER BY created_at DESC LIMIT ?`,
      )
      .all(scope, limit) as Fact[];
  }

  close(): void {
    this.db.close();
  }
}

function defaultDbPath(): string {
  const root = process.env.CLAUDE_AGENTS_HOME ?? join(homedir(), ".claude-agents");
  return join(root, "agents.db");
}

function sanitizeFtsQuery(input: string): string {
  // Strip FTS5 special chars, then wrap each token with prefix matching for fuzzy-ish search
  const tokens = input
    .replace(/["'()]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => `"${t}"*`);
  return tokens.length ? tokens.join(" OR ") : '""';
}
