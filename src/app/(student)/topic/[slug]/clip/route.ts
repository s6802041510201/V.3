// GET /topic/:slug/clip?v=เวอร์ชัน ไฟล์คลิปของหัวข้อที่เผยแพร่อยู่
import { clipFile } from "@/lib/clip-public";
import { anonClient } from "@/lib/public-data";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const db = anonClient();
  const { data } = await db.from("media").select("clip_id").eq("slug", (await params).slug).maybeSingle<{ clip_id: string | null }>();
  // ให้ CDN ของ Vercel จำไฟล์ไว้ จะได้ไม่กินโควตาฟรีของ Supabase ทุกครั้งที่มีคนดู
  return clipFile(db, data?.clip_id, new URL(request.url).searchParams.get("v") ?? "", "public, max-age=31536000, s-maxage=31536000, immutable");
}
