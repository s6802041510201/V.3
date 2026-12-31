// อัปโหลดไฟล์ของคลิปจากเบราว์เซอร์เข้า Supabase โดยตรง (ไฟล์ใหญ่เกินที่จะส่งผ่าน API ของเว็บ)
import type { ClipFiles } from "@/lib/clip-file";
import { newVersion } from "@/lib/clip-file";
import { autoCoverPath, CLIP_BUCKET, MAX_CLIP_GZ, sourcePath, versionPaths } from "@/lib/clips";
import { trNow } from "@/lib/i18n/tr";
import { BUCKET } from "@/lib/storage";
import { createClient } from "@/lib/supabase/client";

/** version = null: อัปโหลดแค่ต้นฉบับ ยังไม่มีฉบับให้นักศึกษาดู */
export type Uploaded = { version: string | null; cover: string | null; undo: () => Promise<void> };

/** อัปโหลดให้ครบทุกไฟล์ ถ้าพลาดกลางทางจะลบไฟล์ที่ส่งไปแล้วและโยนข้อความที่แสดงให้คนอ่านได้ */
export async function uploadClip(id: string, files: ClipFiles, onSize: (mb: string) => void, source?: Blob): Promise<Uploaded & { version: string }> {
  const all = [files.html, files.project, ...(source ? [source] : [])];
  if (all.some((f) => f.size > MAX_CLIP_GZ)) throw new Error(trNow("คลิปใหญ่เกินไป ใช้รูปหรือเสียงที่เล็กลงแล้วลองอีกครั้ง"));
  onSize((all.reduce((sum, f) => sum + f.size, 0) / 1e6).toFixed(1));

  const version = newVersion();
  const paths = versionPaths(id, version);
  const db = createClient();
  const store = db.storage.from(CLIP_BUCKET);
  const sent: string[] = [];
  let cover: string | null = null;
  const undo = async () => {
    if (sent.length) await store.remove(sent).catch(() => null);
    if (cover) await db.storage.from(BUCKET).remove([cover]).catch(() => null);
  };
  for (const [path, file] of [...(source ? [[sourcePath(id), source] as const] : []), [paths.project_path, files.project] as const, [paths.published_path, files.html] as const]) {
    const { error } = await store.upload(path, file, { contentType: "application/gzip" });
    if (error) {
      await undo();
      throw new Error(trNow("อัปโหลดไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง"));
    }
    sent.push(path);
  }
  // ไม่มีภาพปกก็ยังใช้คลิปได้ จึงไม่ถือว่าพลาด
  if (files.cover) {
    const path = autoCoverPath(id, version);
    if (!(await db.storage.from(BUCKET).upload(path, files.cover, { contentType: "image/jpeg" })).error) cover = path;
  }
  return { version, cover, undo };
}

/** อัปโหลดเฉพาะต้นฉบับของคลิปที่เพิ่มใหม่ ฉบับนักศึกษาจะทำตอนกด "บันทึกคลิป" */
export async function uploadSource(id: string, source: Blob, onSize: (mb: string) => void): Promise<Uploaded> {
  if (source.size > MAX_CLIP_GZ) throw new Error(trNow("คลิปใหญ่เกินไป ใช้รูปหรือเสียงที่เล็กลงแล้วลองอีกครั้ง"));
  onSize((source.size / 1e6).toFixed(1));
  const store = createClient().storage.from(CLIP_BUCKET);
  const path = sourcePath(id);
  if ((await store.upload(path, source, { contentType: "application/gzip" })).error) throw new Error(trNow("อัปโหลดไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง"));
  return {
    version: null,
    cover: null,
    undo: async () => {
      await store.remove([path]).catch(() => null);
    },
  };
}
