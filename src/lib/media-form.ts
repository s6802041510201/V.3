// สถานะของฟอร์มสื่อ + ตัวแปลงเป็นข้อมูลที่ส่ง API (ฟังก์ชันล้วน ทดสอบได้)
// ค่าทุกช่องเป็นข้อความเพื่อให้พิมพ์ง่าย แถวมี key คงที่ (ใช้เป็น React key / id ของช่อง / ติดตามตอนลากย้าย)
import { type FormIssue, type RowKeys, sortChaptersByTime } from "@/lib/form-helpers";
import { formatDuration, fromBangkokInputValue, parseDuration, toBangkokInputValue } from "@/lib/format";
import type { MediaAction } from "@/lib/validators";

import { trNow } from "@/lib/i18n/tr";
export type ChapterRow = { key: string; time: string; title: string };
export type SourceRow = { key: string; label: string; url: string; checked_at: string };
export type ContactRow = { key: string; label: string; value: string; url: string };
export type MediaFormInitial = {
  id?: string;
  episode_no: number | null;
  slug: string;
  title: string;
  description: string | null;
  category: string;
  video_169_path: string | null;
  video_916_path: string | null;
  subtitle_path: string | null;
  /** undefined = ฐานข้อมูลยังไม่ได้รัน clips.sql */
  clip_id?: string | null;
  updated_at?: string;
  cover_path: string | null;
  duration_sec: number | null;
  chapters: { time_sec: number; title: string }[];
  sources: { label: string; url: string; checked_at?: string | null }[];
  contacts: { label: string; value: string; url?: string | null }[];
  status: "draft" | "scheduled" | "published";
  publish_at: string | null;
  unpublish_at: string | null;
};

export const EMPTY_MEDIA: MediaFormInitial = {
  episode_no: null,
  slug: "",
  title: "",
  description: "",
  category: "",
  video_169_path: null,
  video_916_path: null,
  subtitle_path: null,
  cover_path: null,
  duration_sec: null,
  chapters: [],
  sources: [],
  contacts: [],
  status: "draft",
  publish_at: null,
  unpublish_at: null,
};

export type FormState = {
  episodeNo: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  video169: string;
  video916: string;
  subtitle: string;
  clipId: string | null;
  cover: string;
  duration: string;
  chapters: ChapterRow[];
  sources: SourceRow[];
  contacts: ContactRow[];
  action: MediaAction;
  publishAt: string;
  unpublishAt: string;
};

/** รหัสสั้นสำหรับแถวใหม่ (ไม่พึ่ง crypto.randomUUID เพราะใช้ไม่ได้บนหน้า http ที่ไม่ใช่ localhost) */
export function newId(): string {
  const c = typeof crypto !== "undefined" ? crypto : undefined;
  if (c && typeof c.randomUUID === "function") return c.randomUUID().slice(0, 8);
  return Math.random().toString(36).slice(2, 10).padEnd(8, "0");
}

export function toFormState(initial: MediaFormInitial): FormState {
  return {
    episodeNo: initial.episode_no?.toString() ?? "",
    slug: initial.slug,
    title: initial.title,
    description: initial.description ?? "",
    category: initial.category,
    video169: initial.video_169_path ?? "",
    video916: initial.video_916_path ?? "",
    subtitle: initial.subtitle_path ?? "",
    clipId: initial.clip_id ?? null,
    cover: initial.cover_path ?? "",
    duration: initial.duration_sec != null ? formatDuration(initial.duration_sec) : "",
    chapters: initial.chapters.map((c) => ({ key: newId(), time: formatDuration(c.time_sec), title: c.title })),
    sources: initial.sources.map((s) => ({
      key: newId(),
      label: s.label,
      url: s.url,
      checked_at: s.checked_at ?? "",
    })),
    contacts: initial.contacts.map((c) => ({ key: newId(), label: c.label, value: c.value, url: c.url ?? "" })),
    action:
      initial.status === "published" ? "publish_now" : initial.status === "scheduled" ? "schedule" : "draft",
    publishAt: toBangkokInputValue(initial.publish_at),
    unpublishAt: toBangkokInputValue(initial.unpublish_at),
  };
}

/** ข้อความสรุปสถานะฟอร์มไว้เทียบว่ามีการแก้ไขหรือยัง (ไม่นับ key ของแถว เพราะสุ่มใหม่ทุกครั้ง) */
export function snapshot(f: FormState): string {
  return JSON.stringify(f, (k, v) => (k === "key" ? undefined : v));
}

const blank = (s: string) => !s.trim();

export type BuiltPayload = {
  payload: Record<string, unknown>;
  rk: RowKeys;
  /** ข้อผิดพลาดที่ตรวจได้ฝั่งฟอร์ม (รูปแบบเวลา ฯลฯ) ก่อนส่งให้ Zod */
  issues: FormIssue[];
};

/**
 * แปลงสถานะฟอร์มเป็นข้อมูลที่ส่ง API
 * - แถวที่เว้นว่างทั้งแถวถูกตัดทิ้ง; บทเรียงตามเวลา
 * - rk = key ของแถวตามลำดับในข้อมูลที่ส่ง เพื่อแปลง index ของ Zod กลับเป็นแถวที่ผู้ใช้เห็น
 */
export function buildPayload(f: FormState, canPublish: boolean, clipsReady = false, now: Date = new Date()): BuiltPayload {
  const issues: FormIssue[] = [];

  const ep = blank(f.episodeNo) ? NaN : Number(f.episodeNo);

  let durationSec: number | null = null;
  if (!blank(f.duration)) {
    durationSec = parseDuration(f.duration);
    if (durationSec === null) issues.push({ key: "duration", message: trNow("ความยาว: ใช้รูปแบบ นาที:วินาที เช่น 5:00") });
  }

  // บท: แถวไม่ว่าง -> แปลงเวลา -> เรียงตามเวลา
  const chapterRows = f.chapters.filter((c) => !blank(c.time) || !blank(c.title));
  const sortedChapters = sortChaptersByTime(chapterRows, parseDuration);
  const chapters = sortedChapters.map((c) => {
    const sec = parseDuration(c.time);
    if (sec === null) {
      issues.push({
        key: `chapters.${c.key}.time`,
        message: blank(c.time)
          ? trNow("บท: กรุณากรอกเวลา เช่น 1:30")
          : trNow("บท: เวลา \"{time}\" ไม่ถูกต้อง ใช้รูปแบบ นาที:วินาที เช่น 1:30", { time: c.time }),
      });
    }
    return { time_sec: sec ?? Number.NaN, title: c.title };
  });

  const sourceRows = f.sources.filter((s) => !blank(s.label) || !blank(s.url));
  const contactRows = f.contacts.filter((c) => !blank(c.label) || !blank(c.value) || !blank(c.url));

  const action: MediaAction = canPublish ? f.action : "draft";
  const publishAtIso = canPublish && action === "schedule" ? fromBangkokInputValue(f.publishAt) : null;
  const unpublishAtIso = canPublish && action !== "draft" ? fromBangkokInputValue(f.unpublishAt) : null;

  if (action === "schedule" && !publishAtIso) {
    issues.push({ key: "publish_at", message: trNow("กรุณาระบุเวลาเริ่มเผยแพร่เมื่อเลือกตั้งเวลา") });
  }
  if (action !== "draft") {
    if (blank(f.video169) && blank(f.video916) && !f.clipId) {
      issues.push({ key: "video", message: trNow("ต้องมีคลิปหรือวิดีโอก่อนเผยแพร่") });
    }
    const start = action === "schedule" ? publishAtIso : now.toISOString();
    if (unpublishAtIso && start && new Date(unpublishAtIso) <= new Date(start)) {
      issues.push({ key: "unpublish_at", message: trNow("เวลาหยุดเผยแพร่ต้องอยู่หลังเวลาเริ่มเผยแพร่") });
    }
  }

  const payload = {
    episode_no: ep,
    slug: f.slug,
    title: f.title,
    description: f.description,
    category: f.category,
    video_169_path: f.video169,
    video_916_path: f.video916,
    subtitle_path: f.subtitle,
    ...(clipsReady ? { clip_id: f.clipId } : {}),
    cover_path: f.cover,
    duration_sec: durationSec,
    chapters,
    sources: sourceRows.map((s) => ({ label: s.label, url: s.url, checked_at: s.checked_at || null })),
    contacts: contactRows.map((c) => ({ label: c.label, value: c.value, url: c.url || null })),
    // Teacher: ส่ง draft เสมอ (เซิร์ฟเวอร์บังคับซ้ำ)
    action,
    publish_at: publishAtIso,
    unpublish_at: unpublishAtIso,
  };

  const rk: RowKeys = {
    chapters: sortedChapters.map((c) => c.key),
    sources: sourceRows.map((s) => s.key),
    contacts: contactRows.map((c) => c.key),
  };

  return { payload, rk, issues };
}
