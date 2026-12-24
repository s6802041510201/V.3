// POST /api/admin/playlists สร้าง Playlist (Admin เท่านั้น)
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

import { getTr } from "@/lib/i18n/server";
import { tx, trMsg } from "@/lib/i18n/tr";
const inputSchema = z.object({
  name: z.string().trim().min(1, tx("กรุณาระบุชื่อ Playlist")).max(100, tx("ชื่อ Playlist ยาวเกิน 100 ตัวอักษร")),
});

export async function POST(request: Request) {
  const tr = await getTr();
  const profile = await getCurrentProfile();
  if (!profile) return NextResponse.json({ error: tr("กรุณาเข้าสู่ระบบ") }, { status: 401 });
  if (!can(profile.role, "playlists.manage"))
    return NextResponse.json({ error: tr("เฉพาะผู้ดูแลระบบที่จัดการ Playlist ได้") }, { status: 403 });

  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: trMsg(tr, parsed.error.issues[0]?.message ?? tx("ข้อมูลไม่ถูกต้อง")) }, { status: 400 });

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("playlists")
    .insert({ name: parsed.data.name, is_home: false })
    .select("id")
    .single();
  if (error) return NextResponse.json({ error: tr("สร้าง Playlist ไม่สำเร็จ กรุณาลองอีกครั้ง") }, { status: 400 });

  return NextResponse.json({ ok: true, id: data.id }, { status: 201 });
}
