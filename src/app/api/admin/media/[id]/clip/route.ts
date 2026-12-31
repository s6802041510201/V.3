// GET /api/admin/media/:id/clip ไฟล์คลิปฉบับที่บันทึกล่าสุด รวมของฉบับร่าง (หน้าดูตัวอย่างของทีมงาน)
import { z } from "zod";
import { clipFile } from "@/lib/clip-public";
import { staffApi } from "@/lib/clips-admin";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await staffApi("media.view");
  if (auth.denied) return auth.denied;
  const id = z.string().uuid().safeParse((await params).id);
  const { data } = id.success ? await auth.db.from("media").select("clip_id").eq("id", id.data).maybeSingle<{ clip_id: string | null }>() : { data: null };
  return clipFile(auth.db, data?.clip_id, null, "private, no-store");
}
