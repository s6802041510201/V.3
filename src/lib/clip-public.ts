import "server-only";
// ไฟล์คลิปของหัวข้อที่กำลังเผยแพร่ สำหรับหน้านักศึกษา
import { CLIP_BUCKET, versionOf } from "@/lib/clips";
import type { Db } from "@/lib/clips-admin";

type Reader = Pick<Db, "from" | "storage">;

const gone = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });

/** ส่งไฟล์คลิปที่บีบอัดแล้ว (เบราว์เซอร์คลายเอง ดู ClipStage) version = null คือไม่ตรวจเวอร์ชัน */
export async function clipFile(db: Reader, clipId: string | null | undefined, version: string | null, cache: string): Promise<Response> {
  if (!clipId) return gone();
  const { data } = await db.from("clips").select("published_path").eq("id", clipId).maybeSingle<{ published_path: string | null }>();
  const path = data?.published_path;
  // ที่อยู่ต้องตรงเวอร์ชันล่าสุด ไม่อย่างนั้น CDN อาจจำไฟล์ใหม่ไว้ใต้ที่อยู่เก่า
  if (!path || (version !== null && versionOf(path) !== version)) return gone();
  const file = await db.storage.from(CLIP_BUCKET).download(path);
  if (file.error) return gone();
  return new Response(file.data.stream(), {
    headers: {
      "Content-Type": "application/gzip",
      "Cache-Control": cache,
      "X-File-Size": String(file.data.size), // ใช้บอกเปอร์เซ็นต์ตอนโหลด
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    },
  });
}
