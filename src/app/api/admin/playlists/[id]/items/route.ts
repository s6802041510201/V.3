// PUT /api/admin/playlists/:id/items บันทึกรายการด่านและลำดับ (Admin เท่านั้น)
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

const idSchema = z.string().uuid();
const inputSchema = z.object({ media_ids: z.array(z.string().uuid()).max(100) });
type Ctx = { params: Promise<{ id: string }> };

export async function PUT(request: Request, { params }: Ctx) {
  const profile = await getCurrentProfile();
  if (!profile) return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  if (!can(profile.role, "playlists.manage"))
    return NextResponse.json({ error: "เฉพาะผู้ดูแลระบบที่จัดการ Playlist ได้" }, { status: 403 });

  const { id } = await params;
  if (!idSchema.safeParse(id).success) return NextResponse.json({ error: "รหัส Playlist ไม่ถูกต้อง" }, { status: 400 });
  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "รายการหัวข้อไม่ถูกต้อง" }, { status: 400 });

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_playlist_items", {
    p_playlist_id: id,
    p_media_ids: parsed.data.media_ids,
  });
  if (error) {
    const message = error.code === "42883" || error.code === "PGRST202"
      ? "ยังไม่ได้ติดตั้งฟังก์ชัน Playlist ใน Supabase กรุณารัน supabase/patches/playlist_admin_functions.sql"
      : error.message.includes("ไม่พบ")
        ? error.message
        : "บันทึกลำดับหัวข้อไม่สำเร็จ กรุณาตรวจสิทธิ์ Admin แล้วลองอีกครั้ง";
    return NextResponse.json({ error: message }, { status: error.code === "P0002" ? 404 : 400 });
  }

  return NextResponse.json({ ok: true });
}
