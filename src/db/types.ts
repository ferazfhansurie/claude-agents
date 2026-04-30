export interface Session {
  id: string;
  name: string;
  working_on: string;
  cwd: string;
  pid: number | null;
  created_at: number;
  last_seen_at: number;
  status: "active" | "idle" | "ended";
}

export interface Message {
  id: number;
  from_session: string;
  to_session: string;
  body: string;
  read_at: number | null;
  created_at: number;
}

export interface Fact {
  id: number;
  scope: string;
  fact: string;
  session_id: string;
  created_at: number;
}

export interface SessionWithStats extends Session {
  unread_count: number;
}
