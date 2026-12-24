// ค่าคงที่และตัวตรวจข้อมูลของฟีเจอร์แอนิเมชันในหลังบ้าน (ใช้ร่วมกันทั้งหน้า, API และคอมโพเนนต์)
import { z } from "zod";

import { tx } from "@/lib/i18n/tr";
/** คลิปตัวอย่างที่มากับเว็บ (ไฟล์อยู่ใน public/) ไม่มีแถวในตาราง animation_clips */
export const BUILTIN_CLIP = {
  slug: "icit-ep01",
  title: tx("ตัวอย่าง: ICIT EP.01 (ไว้ทดลองใช้เครื่องมือ)"),
  src: "/animation/ep01.html",
} as const;

/** บัคเก็ตเก็บไฟล์ .html ของคลิปที่ Admin อัปโหลด (ส่วนตัว อ่านได้เฉพาะ Admin) */
export const CLIP_BUCKET = "animation-clips";
/** ตรงกับ file_size_limit ของบัคเก็ตและ check ของตาราง: 15 MiB */
export const MAX_CLIP_BYTES = 15 * 1024 * 1024;

/** คีย์ช็อตที่ใช้ได้: 0 = ตั้งค่ารวม, 1-999 = ช็อต (จำนวนช็อตจริงขึ้นกับแต่ละคลิป ตัวหน้าแอนิเมชันกรองซ้ำอีกชั้น) */
export const SHOT_KEY_RE = /^(0|[1-9][0-9]{0,2})$/;

/** โค้ดหนึ่งช็อตยาวสุด (ช็อตต้นฉบับยาวไม่ถึง 2,000 ตัวอักษร) */
export const MAX_SHOT_CHARS = 30_000;

/** ขนาดรวมของโค้ดที่แก้ทั้งหมด (ตรงกับ check ในตาราง animation_drafts ที่จำกัด 400,000 ไบต์) */
export const MAX_TOTAL_CHARS = 200_000;

export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const CLIP_PATH_RE = /^clips\/[A-Za-z0-9._-]+\.html$/;

const slugField = z
  .string()
  .max(60, tx("Slug ยาวเกินไป (ไม่เกิน 60 ตัวอักษร)"))
  .regex(SLUG_RE, tx("Slug ใช้ได้เฉพาะตัวอักษรอังกฤษพิมพ์เล็ก ตัวเลข และ - เช่น ep02-account"));

export const codeSchema = z
  .record(z.string().regex(SHOT_KEY_RE, tx("หมายเลขช็อตไม่ถูกต้อง")), z.string().max(MAX_SHOT_CHARS, tx("โค้ดช็อตยาวเกินไป")))
  .refine((c) => Object.values(c).reduce((n, s) => n + s.length, 0) <= MAX_TOTAL_CHARS, tx("โค้ดที่แก้ยาวรวมกันเกินไป"));

/** บันทึกโค้ดที่แก้: key = slug ของคลิป */
export const saveSchema = z.object({ key: slugField, code: codeSchema });

export const createClipSchema = z.object({
  slug: slugField.refine((s) => s !== BUILTIN_CLIP.slug, tx("Slug นี้ถูกใช้โดยคลิปตัวอย่างของระบบ กรุณาตั้งชื่ออื่น")),
  title: z.string().trim().min(1, tx("กรุณากรอกชื่อคลิป")).max(120, tx("ชื่อคลิปยาวเกินไป (ไม่เกิน 120 ตัวอักษร)")),
  htmlPath: z.string().regex(CLIP_PATH_RE, tx("ที่เก็บไฟล์ไม่ถูกต้อง")),
  fileSize: z.number().int().min(1).max(MAX_CLIP_BYTES, tx("ไฟล์ใหญ่เกิน 15 MB")),
});

export const deleteClipSchema = z.object({ slug: slugField });

/** แถวของตาราง animation_clips ที่หน้าเว็บใช้ */
export type ClipRow = {
  id: string;
  slug: string;
  title: string;
  html_path: string;
  file_size: number;
  created_at: string;
  updated_at: string;
};

/** อ่านค่า jsonb จากฐานข้อมูลให้ปลอดภัย: ไม่ผ่านการตรวจ = ไม่ใช้ */
export function parseStoredCode(raw: unknown): Record<string, string> {
  const r = codeSchema.safeParse(raw);
  return r.success ? r.data : {};
}

/** error code ของ Postgres/PostgREST ที่แปลว่า "ยังไม่มีตาราง" (ยังไม่ได้รัน SQL ของฟีเจอร์นี้) */
export function isMissingTable(error: { code?: string } | null | undefined): boolean {
  return error?.code === "42P01" || error?.code === "PGRST205";
}

/** สร้าง slug จากชื่อที่พิมพ์ (เฉพาะส่วนที่เป็นอังกฤษ/ตัวเลข) ใช้เป็นค่าเริ่มต้นให้ผู้ใช้แก้เอง */
export function suggestSlug(text: string): string {
  return text
    .toLowerCase()
    .replace(/\.html?$/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
}
