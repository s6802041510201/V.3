// ตรรกะฝั่งเซิร์ฟเวอร์ของสื่อ: แปลงข้อมูลจากฟอร์มเป็นแถวในฐานข้อมูล + แปลง error เป็นข้อความไทย
// ใช้ใน Route Handler เท่านั้น
import type { RoleName } from "@/lib/permissions";
import type { MediaInput } from "@/lib/validators";

import { tx } from "@/lib/i18n/tr";
export type ExistingMedia = {
  status: "draft" | "scheduled" | "published";
  publish_at: string | null;
  deleted_at: string | null;
};

type SupabaseLikeError = { code?: string; message?: string; details?: string | null } | null;

/**
 * สร้างแถวที่จะบันทึก
 * - Editor: ไม่ส่ง status/publish_at/unpublish_at เลย (ฐานข้อมูลบังคับเป็นฉบับร่างอยู่แล้ว)
 * - Admin: คำนวณ status จาก action
 *     draft        -> ฉบับร่าง
 *     publish_now  -> เผยแพร่ (ถ้าเคยเผยแพร่แล้วคงเวลาเริ่มเดิมไว้)
 *     schedule     -> ถ้าเวลาเริ่มอยู่ในอนาคต = scheduled ถ้าเป็นอดีต = published
 * คืน { error } ถ้าข้อมูลการเผยแพร่ไม่สมเหตุสมผล
 */
export function buildMediaRow(
  input: MediaInput,
  role: RoleName,
  existing: ExistingMedia | null,
  /** หัวข้อมีคลิปที่บันทึกแล้ว (พร้อมให้นักศึกษาดู) */
  clipReady = false,
  now: Date = new Date(),
): { row: Record<string, unknown> } | { error: string } {
  const content = {
    episode_no: input.episode_no,
    slug: input.slug,
    title: input.title,
    description: input.description,
    category: input.category,
    video_169_path: input.video_169_path,
    video_916_path: input.video_916_path,
    subtitle_path: input.subtitle_path,
    cover_path: input.cover_path,
    duration_sec: input.duration_sec,
    chapters: input.chapters,
    sources: input.sources,
    contacts: input.contacts,
    // ไม่ส่งช่องนี้ถ้าฟอร์มไม่ได้ส่งมา (ฐานข้อมูลที่ยังไม่ได้รัน clips.sql ไม่มีคอลัมน์นี้)
    ...(input.clip_id === undefined ? {} : { clip_id: input.clip_id }),
  };

  if (role !== "admin") {
    return { row: content };
  }

  const unpublishAt = input.unpublish_at;
  let status: "draft" | "scheduled" | "published";
  let publishAt: string | null;

  if (input.action === "draft") {
    status = "draft";
    publishAt = input.publish_at;
  } else if (input.action === "publish_now") {
    status = "published";
    publishAt =
      existing?.status === "published" && existing.publish_at
        ? existing.publish_at
        : now.toISOString();
  } else {
    if (!input.publish_at) return { error: tx("กรุณาระบุเวลาเริ่มเผยแพร่เมื่อเลือกตั้งเวลา") };
    publishAt = input.publish_at;
    status = new Date(publishAt) > now ? "scheduled" : "published";
  }

  if (status !== "draft") {
    if (!input.video_169_path && !input.video_916_path && !clipReady) {
      return {
        error: input.clip_id
          ? tx("คลิปนี้ยังไม่เคยบันทึก เลือก “ฉบับร่าง” ก่อน แล้วกดแก้ไขคลิปและบันทึกคลิปหนึ่งครั้ง จึงจะเผยแพร่ได้")
          : tx("ต้องมีคลิปหรือวิดีโอก่อนเผยแพร่"),
      };
    }
  }
  if (unpublishAt && publishAt && new Date(unpublishAt) <= new Date(publishAt)) {
    return { error: tx("เวลาหยุดเผยแพร่ต้องอยู่หลังเวลาเริ่มเผยแพร่") };
  }

  return {
    row: { ...content, status, publish_at: publishAt, unpublish_at: unpublishAt },
  };
}

/** แปลง error จาก Supabase/Postgres เป็นข้อความไทย + HTTP status */
export function mapDbError(error: SupabaseLikeError): { message: string; status: number; field?: "episode_no" | "slug" } {
  const msg = `${error?.message ?? ""} ${error?.details ?? ""}`;
  switch (error?.code) {
    case "23505":
      if (msg.includes("media_episode_no_uq"))
        return { message: tx("หมายเลขหัวข้อนี้ถูกใช้แล้ว กรุณาเลือกหมายเลขอื่น"), status: 409, field: "episode_no" };
      if (msg.includes("media_slug_uq"))
        return { message: tx("Slug นี้ถูกใช้แล้ว กรุณาตั้งชื่อใหม่"), status: 409, field: "slug" };
      if (msg.includes("media_clip_id_uq")) return { message: tx("คลิปนี้อยู่ในหัวข้ออื่นแล้ว"), status: 409 };
      return { message: tx("ข้อมูลซ้ำกับรายการที่มีอยู่"), status: 409 };
    case "23514":
      if (msg.includes("media_not_draft_needs_video_ck"))
        return { message: tx("ต้องมีคลิปหรือวิดีโอก่อนเผยแพร่"), status: 400 };
      if (msg.includes("media_publish_window_ck"))
        return { message: tx("เวลาหยุดเผยแพร่ต้องอยู่หลังเวลาเริ่มเผยแพร่"), status: 400 };
      if (msg.includes("media_not_draft_needs_date_ck"))
        return { message: tx("ต้องระบุเวลาเริ่มเผยแพร่"), status: 400 };
      return { message: tx("ข้อมูลไม่ผ่านเงื่อนไขของระบบ กรุณาตรวจอีกครั้ง"), status: 400 };
    case "42501":
      // มาจาก trigger (บทบาท editor ในฐานข้อมูล แสดงเป็น Teacher) หรือ RLS
      // ข้อความจากฐานข้อมูลยังเขียนว่า Editor จึงแปลงเป็นข้อความที่โค้ดกำหนดเอง ไม่ส่งต่อตรง ๆ
      if (error?.message?.includes("Editor"))
        return {
          message: error.message.includes("แก้ไขได้เฉพาะ") // i18n-ignore: ข้อมูล/ข้อความที่ต้องตรงกับฐานข้อมูล ไม่แปล
            ? tx("บทบาท Teacher แก้ไขได้เฉพาะสื่อที่เป็นฉบับร่าง")
            : tx("บทบาท Teacher ไม่มีสิทธิ์เปลี่ยนสถานะ เวลาเผยแพร่ หรือลบสื่อ"),
          status: 403,
        };
      return { message: tx("บัญชีนี้ไม่มีสิทธิ์ทำรายการนี้"), status: 403 };
    default:
      return { message: tx("บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง"), status: 500 };
  }
}

/** slug ของสำเนา: "<slug>-copy", "<slug>-copy-2", ... (รูปแบบต้องผ่านกฎ slug และไม่เกิน 60 ตัวอักษร) */
export function copySlug(slug: string, attempt: number): string {
  const suffix = attempt <= 1 ? "-copy" : `-copy-${attempt}`;
  const base = slug.slice(0, 60 - suffix.length).replace(/-+$/, "");
  return `${base}${suffix}`;
}

/** ชื่อเรื่องของสำเนา เติม " (สำเนา)" และตัดส่วนหน้าให้รวมไม่เกิน 150 ตัวอักษร */
export function copyTitle(title: string): string {
  const tag = " (สำเนา)"; // i18n-ignore: ข้อมูล/ข้อความที่ต้องตรงกับฐานข้อมูล ไม่แปล
  return `${title.slice(0, 150 - tag.length)}${tag}`;
}
