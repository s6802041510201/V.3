// แปลงบันทึกในตาราง audit_logs เป็นประโยคที่คนอ่านเข้าใจ: ใคร ทำอะไร กับหัวข้อไหน เปลี่ยนจากอะไรเป็นอะไร
// (audit_logs เขียนโดย trigger ในฐานข้อมูลทุกครั้งที่มีการแก้ไข ดู supabase/schema.sql ข้อ 8)
import { faqTopicId, faqTopicLabel } from "@/lib/faq-topics";
import { AUTO_COVER_RE } from "@/lib/clips";
import { formatDateTime } from "@/lib/format";
import { tx } from "@/lib/i18n/tr";

type Json = Record<string, unknown>;
export type AuditRow = {
  id: number;
  actor_id: string | null;
  action: "insert" | "update" | "delete";
  table_name: string;
  record_id: string | null;
  old_data: Json | null;
  new_data: Json | null;
  created_at: string;
};
export type Tone = "add" | "edit" | "publish" | "remove";
export type Change = { label: string; before: string | null; after: string | null };
export type HistoryEvent = { id: number; at: string; actorId: string | null; verb: string; tone: Tone; target: string; mediaId: string | null; changes: Change[] };

/** ชื่อปัจจุบันของสิ่งที่ถูกอ้างถึง ไว้แปลงรหัสเป็นชื่อ */
export type Names = { topicOfClip: ReadonlyMap<string, { id: string; title: string }>; playlists: ReadonlyMap<string, string>; liveMedia: ReadonlySet<string>; roles: ReadonlyMap<number, string> };

export const HISTORY_TABLES = ["media", "clips", "playlists", "playlist_items", "faqs", "profiles"];

const TEXT: [string, string][] = [
  ["title", tx("ชื่อเรื่อง")],
  ["description", tx("คำอธิบาย")],
  ["category", tx("หมวดหมู่")],
  ["episode_no", tx("หมายเลขหัวข้อ")],
  ["slug", "Slug"],
];
const FILES: [string, string][] = [
  ["clip_id", tx("คลิป .html")],
  ["video_169_path", tx("วิดีโอ 16:9 (แนวนอน)")],
  ["video_916_path", tx("วิดีโอ 9:16 (แนวตั้ง)")],
  ["subtitle_path", tx("ไฟล์ซับ (.vtt)")],
  ["cover_path", tx("ภาพปก")],
];
const LISTS: [string, string][] = [
  ["sources", tx("แหล่งข้อมูลทางการ")],
  ["contacts", tx("ช่องทางติดต่อ")],
  ["chapters", tx("บท (Chapters)")],
];

const str = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const short = (v: string): string => (v.length > 160 ? `${v.slice(0, 160)}…` : v);
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const size = (v: unknown): number => (Array.isArray(v) ? v.length : 0);

function mediaChanges(old: Json, now: Json): Change[] {
  const out: Change[] = [];
  for (const [key, label] of TEXT) if (!same(old[key], now[key]) && str(old[key]) !== str(now[key])) out.push({ label, before: short(str(old[key])) || "–", after: short(str(now[key])) || "–" });
  for (const [key, label] of FILES) {
    if (same(old[key], now[key])) continue;
    if (key === "cover_path" && AUTO_COVER_RE.test(str(now[key]))) continue; // ภาพปกที่ระบบทำจากคลิป
    out.push({ label, before: null, after: !now[key] ? tx("เอาออก") : old[key] ? tx("เปลี่ยนไฟล์") : tx("ใส่ไฟล์") });
  }
  for (const [key, label] of LISTS) if (!same(old[key], now[key])) out.push({ label, before: size(old[key]) === size(now[key]) ? null : String(size(old[key])), after: size(old[key]) === size(now[key]) ? tx("แก้รายละเอียด") : String(size(now[key])) });
  return out;
}

/** คืน null ถ้าเป็นการเปลี่ยนที่ระบบทำเอง ไม่ใช่สิ่งที่คนกด */
function toEvent(row: AuditRow, names: Names): HistoryEvent | null {
  const old = row.old_data ?? {};
  const now = row.new_data ?? {};
  const base = { id: row.id, at: row.created_at, actorId: row.actor_id, changes: [] as Change[] };

  if (row.table_name === "media") {
    const target = str(now.title) || str(old.title);
    const event = (verb: string, tone: Tone, changes: Change[] = []): HistoryEvent => ({ ...base, verb, tone, target, changes, mediaId: row.record_id && names.liveMedia.has(row.record_id) ? row.record_id : null });
    if (row.action === "insert") return event(tx("เพิ่มหัวข้อ"), "add");
    if (row.action === "delete") return event(tx("ลบถาวร"), "remove");
    if (!old.deleted_at && now.deleted_at) return event(tx("ย้ายไปถังขยะ"), "remove");
    if (old.deleted_at && !now.deleted_at) return event(tx("กู้คืนจากถังขยะ"), "add");
    if (old.deleted_at && now.deleted_at) return null;
    const changes = mediaChanges(old, now);
    if (old.status !== now.status) return event(now.status === "draft" ? tx("ยกเลิกเผยแพร่") : now.status === "scheduled" ? tx("ตั้งเวลาเผยแพร่") : tx("เผยแพร่"), now.status === "draft" ? "remove" : "publish", changes);
    if (!same(old.publish_at, now.publish_at) || !same(old.unpublish_at, now.unpublish_at)) return event(tx("เปลี่ยนเวลาเผยแพร่"), "publish", changes);
    return changes.length ? event(tx("แก้ไข"), "edit", changes) : null;
  }
  if (row.table_name === "clips") {
    if (row.action !== "update" || !now.published_path || same(old.published_path, now.published_path)) return null;
    const topic = names.topicOfClip.get(row.record_id ?? "");
    return { ...base, verb: tx("บันทึกคลิป"), tone: "edit", target: topic?.title ?? str(now.title), mediaId: topic?.id ?? null };
  }
  if (row.table_name === "playlists") {
    const verb = row.action === "insert" ? tx("สร้าง Playlist") : row.action === "delete" ? tx("ลบ Playlist") : !same(old.name, now.name) ? tx("เปลี่ยนชื่อ Playlist") : !old.is_home && now.is_home ? tx("ใช้เป็น Playlist หน้าแรก") : null;
    return verb ? { ...base, verb, tone: row.action === "delete" ? "remove" : row.action === "insert" ? "add" : "edit", target: str(now.name) || str(old.name), mediaId: null } : null;
  }
  if (row.table_name === "playlist_items") {
    const name = names.playlists.get(str(now.playlist_id) || str(old.playlist_id));
    return name ? { ...base, verb: tx("จัดหัวข้อใน Playlist"), tone: "edit", target: name, mediaId: null } : null;
  }
  if (row.table_name === "faqs") {
    const event = (verb: string, tone: Tone, changes: Change[] = [], target = str(now.question) || str(old.question)): HistoryEvent => ({ ...base, verb, tone, target, changes, mediaId: null });
    if (row.action === "insert") return event(tx("เพิ่มคำถาม FAQ"), "add");
    if (row.action === "delete") return event(tx("ลบคำถาม FAQ"), "remove");
    const changes: Change[] = [];
    for (const [key, label] of [["question", tx("คำถาม")], ["answer", tx("คำตอบ")]] as const) if (!same(old[key], now[key])) changes.push({ label, before: short(str(old[key])) || "–", after: short(str(now[key])) || "–" });
    if (!same(old.category, now.category)) changes.push({ label: tx("หัวข้อ"), before: faqTopicLabel(faqTopicId(str(old.category)), "th"), after: faqTopicLabel(faqTopicId(str(now.category)), "th") });
    if (!same(old.media_id, now.media_id)) changes.push({ label: tx("คลิปที่เกี่ยวข้อง"), before: null, after: now.media_id ? tx("เปลี่ยนคลิป") : tx("เอาออก") });
    if (old.is_published !== now.is_published) return event(now.is_published ? tx("เผยแพร่คำถาม FAQ") : tx("ซ่อนคำถาม FAQ"), now.is_published ? "publish" : "remove", changes);
    if (changes.length) return event(tx("แก้ไขคำถาม FAQ"), "edit", changes);
    return same(old.sort_order, now.sort_order) ? null : event(tx("จัดลำดับ"), "edit", [], "FAQ");
  }
  if (row.table_name === "profiles") {
    const event = (verb: string, tone: Tone, changes: Change[] = []): HistoryEvent => ({ ...base, verb, tone, target: str(now.name) || str(old.name) || "–", changes, mediaId: null });
    if (row.action === "insert") return event(tx("เพิ่มบัญชีผู้ใช้"), "add");
    if (row.action === "delete") return event(tx("ลบบัญชีผู้ใช้"), "remove");
    const role = (v: unknown) => names.roles.get(Number(v)) ?? "–";
    const changes: Change[] = [];
    if (!same(old.name, now.name)) changes.push({ label: tx("ชื่อ"), before: str(old.name) || "–", after: str(now.name) || "–" });
    if (!same(old.role_id, now.role_id)) changes.push({ label: tx("บทบาท"), before: role(old.role_id), after: role(now.role_id) });
    if (old.status !== now.status) return now.status === "suspended" ? event(tx("ปิดบัญชีผู้ใช้"), "remove", changes) : event(tx("เปิดบัญชีผู้ใช้"), "publish", changes);
    return changes.length ? event(tx("แก้ไขบัญชีผู้ใช้"), "edit", changes) : null;
  }
  return null;
}

/** รวมรายการซ้ำที่คนเดียวกันทำติดกัน (เช่น จัดลำดับ Playlist หนึ่งครั้งเขียนหลายแถว) */
const REPEAT_MS = 5 * 60_000;

export function toHistory(rows: AuditRow[], names: Names): HistoryEvent[] {
  const out: HistoryEvent[] = [];
  for (const row of rows) {
    const e = toEvent(row, names);
    if (!e) continue;
    const last = out.at(-1);
    const repeat = last && !e.changes.length && !last.changes.length && last.verb === e.verb && last.target === e.target && last.actorId === e.actorId && Date.parse(last.at) - Date.parse(e.at) < REPEAT_MS;
    if (!repeat) out.push(e);
  }
  return out;
}

const day = (iso: string): string => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date(iso));
export type When = { kind: "today" | "yesterday" | "older"; day: string; time: string; minutes: number };

/** วันและเวลาไทยของเหตุการณ์ เทียบกับตอนนี้ */
export function when(iso: string, lang: "th" | "en", now: number = Date.now()): When {
  const d = day(iso);
  const kind = d === day(new Date(now).toISOString()) ? "today" : d === day(new Date(now - 86_400_000).toISOString()) ? "yesterday" : "older";
  const full = formatDateTime(iso, lang);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  return { kind, day: full.replace(time, "").replace(/[\s,]+$/, "").trim(), time, minutes: Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000)) };
}

/** ตัวอักษรแรกของชื่อสำหรับวงกลม (ข้ามสระนำหน้าของไทย) */
export const initial = (name: string): string => name.replace(/^[เแโใไ\s]+/, "").charAt(0).toUpperCase() || "?";
