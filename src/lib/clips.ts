// คลิปที่แก้ได้ของหัวข้อ (media.clip_id): ชนิดข้อมูลและกติกาที่ใช้ร่วมกันทั้งฝั่งเซิร์ฟเวอร์และเบราว์เซอร์
export const CLIP_BUCKET = "clips";
/** ไฟล์ HTML ที่รับ (ก่อนบีบอัด) */
export const MAX_CLIP_HTML = 40 * 1024 * 1024;
/** ขนาดหลังบีบอัด ต้องไม่เกินที่ตั้งไว้ในบัคเก็ต (supabase/patches/clips.sql) */
export const MAX_CLIP_GZ = 20 * 1024 * 1024;
/** เกินนี้ Vercel ไม่จำไฟล์ไว้ให้ ทุกครั้งที่มีคนดูจะกินโควตาฟรีของ Supabase */
export const CACHEABLE_GZ = 10 * 1024 * 1024;

/** คลิป ICIT ที่มากับเว็บ ใช้เป็นต้นแบบของคลิปที่ไม่มีไฟล์ต้นฉบับเอง */
export const TEMPLATE_URL = "/clip3d/icit.html";

export type ClipRow = {
  id: string;
  title: string;
  /** คลิป ICIT ตัวแรก: งานที่แก้ค้างในเบราว์เซอร์ใช้ชื่อที่เก็บเดิม */
  builtin: boolean;
  source_path: string | null;
  project_path: string | null;
  published_path: string | null;
  scenes: number;
  duration_sec: number;
  saved_at: string | null;
  updated_by: string | null;
  unused_at: string | null;
};
export const CLIP_COLUMNS = "id,title,builtin,source_path,project_path,published_path,scenes,duration_sec,saved_at,updated_by,unused_at";

export const VERSION_RE = /^[a-z0-9]{6,20}$/;
export const sourcePath = (id: string) => `source/${id}.html.gz`;
export const versionPaths = (id: string, version: string) => ({
  published_path: `published/${id}/${version}.html.gz`,
  project_path: `project/${id}/${version}.json.gz`,
});
/** รหัสเวอร์ชันจากที่อยู่ไฟล์ เช่น published/<id>/abc123.html.gz -> abc123 */
export const versionOf = (path: string | null): string => path?.match(/\/([a-z0-9]+)\.[a-z.]+$/)?.[1] ?? "";

/** ภาพปกที่ระบบทำจากคลิป (บัคเก็ต media) เปลี่ยนตามคลิปได้ ส่วนภาพที่คนเลือกเองระบบไม่แตะ */
export const autoCoverPath = (id: string, version: string) => `covers/clip_${id}_${version}.jpg`;
export const AUTO_COVER_RE = /^covers\/clip_[0-9a-f-]{36}_[a-z0-9]{6,20}\.jpg$/;

/** ของในถังขยะและคลิปที่ไม่ได้ใช้ เก็บไว้กี่วัน */
export const TRASH_DAYS = 30;
/** เหลืออีกกี่วันก่อนลบถาวร 0 = หมดเวลาแล้ว */
export const trashDaysLeft = (since: string): number => Math.max(0, Math.ceil(TRASH_DAYS - (Date.now() - Date.parse(since)) / 86_400_000));
/** เวลาตัด: ของที่ลบก่อนเวลานี้หมดอายุแล้ว */
export const trashCutoff = (): string => new Date(Date.now() - TRASH_DAYS * 86_400_000).toISOString();
