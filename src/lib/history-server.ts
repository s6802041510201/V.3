import "server-only";
// อ่านประวัติการแก้ไข (RLS ให้เฉพาะ Admin)
import type { Db } from "@/lib/clips-admin";
import { type AuditRow, HISTORY_TABLES, type HistoryEvent, toHistory } from "@/lib/history";

export type HistoryPage = { events: HistoryEvent[]; people: Map<string, string>; topics: { id: string; title: string; episode_no: number }[]; next: number | null; error: boolean };
type Topic = { id: string; title: string; episode_no: number; clip_id?: string | null };

export async function fetchHistory(db: Db, opts: { limit: number; before?: number; actor?: string; topic?: string; tables?: string[] }): Promise<HistoryPage> {
  const [{ data: media }, { data: playlists }, { data: people }, { data: roles }] = await Promise.all([
    db.from("media").select("*").is("deleted_at", null).order("episode_no").overrideTypes<Topic[]>(),
    db.from("playlists").select("id,name"),
    db.from("profiles").select("id,name"),
    db.from("roles").select("id,name"),
  ]);
  const topics = media ?? [];

  let query = db.from("audit_logs").select("id,actor_id,action,table_name,record_id,old_data,new_data,created_at").in("table_name", opts.tables ?? HISTORY_TABLES).order("id", { ascending: false }).limit(opts.limit);
  if (opts.before) query = query.lt("id", opts.before);
  if (opts.actor) query = query.eq("actor_id", opts.actor);
  const topic = topics.find((t) => t.id === opts.topic);
  if (topic) query = query.in("record_id", [topic.id, ...(topic.clip_id ? [topic.clip_id] : [])]);
  const { data, error } = await query.overrideTypes<AuditRow[]>();
  const rows = data ?? [];

  return {
    events: toHistory(rows, {
      topicOfClip: new Map(topics.flatMap((t) => (t.clip_id ? [[t.clip_id, t] as const] : []))),
      playlists: new Map((playlists ?? []).map((p) => [String(p.id), String(p.name)])),
      liveMedia: new Set(topics.map((t) => t.id)),
      roles: new Map((roles ?? []).map((r) => [Number(r.id), r.name === "admin" ? "Admin" : "Teacher"])),
    }),
    people: new Map((people ?? []).map((p) => [String(p.id), String(p.name)])),
    topics: topics.map(({ id, title, episode_no }) => ({ id, title, episode_no })),
    next: rows.length === opts.limit ? rows[rows.length - 1].id : null,
    error: !!error,
  };
}
