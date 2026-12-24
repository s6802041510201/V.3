// PATCH /api/admin/playlists/:id แก้ชื่อหรือเลือก Playlist หน้าแรก
// DELETE /api/admin/playlists/:id ลบ Playlist ที่ไม่ใช่หน้าแรก
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

import { getTr } from "@/lib/i18n/server";
import { tx, trMsg } from "@/lib/i18n/tr";
const idSchema = z.string().uuid();
const patchSchema = z.object({
  name: z.string().trim().min(1, tx("กรุณาระบุชื่อ Playlist")).max(100, tx("ชื่อ Playlist ยาวเกิน 100 ตัวอักษร")).optional(),
  is_home: z.literal(true).optional(),
}).refine((value) => value.name !== undefined || value.is_home === true, tx("ไม่มีข้อมูลที่ต้องการแก้ไข"));

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Ctx) {
  const tr = await getTr();
  const profile = await getCurrentProfile();
  if (!profile) return NextResponse.json({ error: tr("กรุณาเข้าสู่ระบบ") }, { status: 401 });
  if (!can(profile.role, "playlists.manage"))
    return NextResponse.json({ error: tr("เฉพาะผู้ดูแลระบบที่จัดการ Playlist ได้") }, { status: 403 });

  const { id } = await params;
  if (!idSchema.safeParse(id).success) return NextResponse.json({ error: tr("รหัส Playlist ไม่ถูกต้อง") }, { status: 400 });
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: trMsg(tr, parsed.error.issues[0]?.message ?? tx("ข้อมูลไม่ถูกต้อง")) }, { status: 400 });

  const supabase = await createClient();
  if (parsed.data.name !== undefined) {
    const { data, error } = await supabase.from("playlists").update({ name: parsed.data.name }).eq("id", id).select("id");
    if (error) return NextResponse.json({ error: tr("เปลี่ยนชื่อ Playlist ไม่สำเร็จ") }, { status: 400 });
    if (!data?.length) return NextResponse.json({ error: tr("ไม่พบ Playlist ที่เลือก") }, { status: 404 });
  }

  if (parsed.data.is_home) {
    const { error } = await supabase.rpc("set_home_playlist", { p_playlist_id: id });
    if (error) {
      const message = error.code === "42883" || error.code === "PGRST202"
        ? tr("ยังไม่ได้ติดตั้งฟังก์ชัน Playlist ใน Supabase กรุณารัน supabase/patches/playlist_admin_functions.sql")
        : error.message.includes("ไม่พบ Playlist") // i18n-ignore: ข้อมูล/ข้อความที่ต้องตรงกับฐานข้อมูล ไม่แปล
          ? tr("ไม่พบ Playlist ที่เลือก")
          : tr("ตั้ง Playlist หน้าแรกไม่สำเร็จ กรุณาตรวจสิทธิ์ Admin และลองอีกครั้ง");
      return NextResponse.json({ error: message }, { status: error.code === "P0002" ? 404 : 400 });
    }
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, { params }: Ctx) {
  const tr = await getTr();
  const profile = await getCurrentProfile();
  if (!profile) return NextResponse.json({ error: tr("กรุณาเข้าสู่ระบบ") }, { status: 401 });
  if (!can(profile.role, "playlists.manage"))
    return NextResponse.json({ error: tr("เฉพาะผู้ดูแลระบบที่จัดการ Playlist ได้") }, { status: 403 });

  const { id } = await params;
  if (!idSchema.safeParse(id).success) return NextResponse.json({ error: tr("รหัส Playlist ไม่ถูกต้อง") }, { status: 400 });

  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_playlist", { p_playlist_id: id });
  if (error) {
    const message = error.code === "42883" || error.code === "PGRST202"
      ? tr("ยังไม่ได้ติดตั้งฟังก์ชัน Playlist ใน Supabase กรุณารัน supabase/patches/playlist_admin_functions.sql")
      : error.message.includes("หน้าแรก") // i18n-ignore: ข้อมูล/ข้อความที่ต้องตรงกับฐานข้อมูล ไม่แปล
        ? tr("เลือก Playlist หน้าแรกชุดอื่นก่อนลบชุดนี้")
        : error.message.includes("ไม่พบ") // i18n-ignore: ข้อมูล/ข้อความที่ต้องตรงกับฐานข้อมูล ไม่แปล
          ? tr("ไม่พบ Playlist ที่เลือก")
          : tr("ลบ Playlist ไม่สำเร็จ กรุณาตรวจสิทธิ์ Admin แล้วลองอีกครั้ง");
    return NextResponse.json({ error: message }, { status: error.code === "P0002" ? 404 : 400 });
  }
  return NextResponse.json({ ok: true });
}
