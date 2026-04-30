import type { Fact, Message, Session, SessionWithStats } from "./db/types.js";

export function formatSession(s: Session): string {
  return [
    `id:         ${s.id}`,
    `name:       ${s.name}`,
    `working on: ${s.working_on}`,
    `cwd:        ${s.cwd}`,
    `status:     ${s.status}`,
    `last seen:  ${formatTime(s.last_seen_at)}`,
  ].join("\n");
}

export function formatSessionList(sessions: SessionWithStats[], myId: string): string {
  const header = `${sessions.length} session${sessions.length === 1 ? "" : "s"}`;
  const rows = sessions.map((s) => {
    const me = s.id === myId ? " (you)" : "";
    const unread = s.unread_count > 0 ? `  📬 ${s.unread_count} unread` : "";
    const status = statusBadge(s.status);
    return `  ${status} ${s.name}${me}\n     ${s.working_on}\n     last seen ${formatRelative(s.last_seen_at)}${unread}`;
  });
  return `${header}\n\n${rows.join("\n\n")}`;
}

export function formatInbox(messages: Message[], senderNames: Map<string, string>): string {
  const header = `${messages.length} message${messages.length === 1 ? "" : "s"}`;
  const rows = messages.map((m) => {
    const from = senderNames.get(m.from_session) ?? m.from_session;
    const time = formatRelative(m.created_at);
    return `  from ${from} · ${time}\n  ${indent(m.body)}`;
  });
  return `${header}\n\n${rows.join("\n\n")}`;
}

export function formatFacts(facts: Fact[], sessionNames: Map<string, string>): string {
  const header = `${facts.length} fact${facts.length === 1 ? "" : "s"}`;
  const rows = facts.map((f) => {
    const author = sessionNames.get(f.session_id) ?? f.session_id;
    const time = formatRelative(f.created_at);
    return `  [${f.scope}] ${f.fact}\n     — ${author} · ${time}`;
  });
  return `${header}\n\n${rows.join("\n\n")}`;
}

function statusBadge(status: Session["status"]): string {
  switch (status) {
    case "active":
      return "●";
    case "idle":
      return "○";
    case "ended":
      return "×";
  }
}

function formatTime(ts: number): string {
  return new Date(ts).toISOString().replace("T", " ").slice(0, 19);
}

function formatRelative(ts: number): string {
  const diff = Date.now() - ts;
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  return `${day}d ago`;
}

function indent(text: string, prefix = "  "): string {
  return text
    .split("\n")
    .map((line) => `${prefix}${line}`)
    .join("\n");
}
