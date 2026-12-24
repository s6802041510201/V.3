// PUT /api/admin/animation บันทึกโค้ดช็อตที่แก้ของคลิปหนึ่ง (key = slug ของคลิป) (Admin เท่านั้น)
// ชั้นแรกตรวจสิทธิ์ที่นี่ ชั้นสุดท้ายคือ RLS ของตาราง animation_drafts (ดู supabase/patches/animation_drafts.sql)
import { NextResponse } from "next/server";
import { isMissingTable, saveSchema } from "@/lib/animation-config";
import { getCurrentProfile } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

import { getTr } from "@/lib/i18n/server";
import { tx, trMsg } from "@/lib/i18n/tr";
export async function PUT(request: Request) {
  const tr = await getTr();
  const profile = await getCurrentProfile();
  if (!profile) return NextResponse.json({ error: tr("กรุณาเข้าสู่ระบบ") }, { status: 401 });
  if (!can(profile.role, "animation.manage"))
    return NextResponse.json({ error: tr("เฉพาะผู้ดูแลระบบที่แก้แอนิเมชันได้") }, { status: 403 });

  const parsed = saveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: trMsg(tr, parsed.error.issues[0]?.message ?? tx("ข้อมูลไม่ถูกต้อง")) }, { status: 400 });

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("animation_drafts")
    .upsert({ key: parsed.data.key, code: parsed.data.code }, { onConflict: "key" })
    .select("updated_at")
    .single();

  if (error) {
    if (isMissingTable(error))
      return NextResponse.json(
        { error: tr("ยังไม่มีตาราง animation_drafts ใน Supabase กรุณารันไฟล์ supabase/patches/animation_drafts.sql และ animation_clips.sql ก่อน") },
        { status: 503 },
      );
    return NextResponse.json({ error: tr("บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง") }, { status: 400 });
  }
  return NextResponse.json({ ok: true, updatedAt: data.updated_at });
}
