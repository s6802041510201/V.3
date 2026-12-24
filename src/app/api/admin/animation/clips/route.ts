// /api/admin/animation/clips  จัดการรายการคลิปแอนิเมชัน (Admin เท่านั้น)
//   POST   เพิ่มคลิปที่อัปโหลดไฟล์ .html เข้าบัคเก็ตแล้ว (หน้าเว็บอัปโหลดไฟล์ตรงเข้า Storage ก่อน แล้วเรียก API นี้บันทึกรายการ)
//   DELETE ลบคลิป: ลบไฟล์ในบัคเก็ต โค้ดที่แก้ไว้ และแถวรายการ (ลบแล้วกู้คืนไม่ได้)
// ชั้นแรกตรวจสิทธิ์ที่นี่ ชั้นสุดท้ายคือ RLS (Admin เท่านั้น) ของตารางและบัคเก็ต ดู supabase/patches/animation_clips.sql
import { NextResponse } from "next/server";
import { CLIP_BUCKET, createClipSchema, deleteClipSchema, isMissingTable } from "@/lib/animation-config";
import { getCurrentProfile } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

import { getTr } from "@/lib/i18n/server";
import { type Tr, trMsg, tx } from "@/lib/i18n/tr";
const MISSING_TABLE =
  tx("ยังไม่มีตาราง animation_clips ใน Supabase กรุณารันไฟล์ supabase/patches/animation_clips.sql ก่อน");

async function guard(tr: Tr) {
  const profile = await getCurrentProfile();
  if (!profile) return NextResponse.json({ error: tr("กรุณาเข้าสู่ระบบ") }, { status: 401 });
  if (!can(profile.role, "animation.manage"))
    return NextResponse.json({ error: tr("เฉพาะผู้ดูแลระบบที่จัดการคลิปแอนิเมชันได้") }, { status: 403 });
  return null;
}

export async function POST(request: Request) {
  const tr = await getTr();
  const denied = await guard(tr);
  if (denied) return denied;

  const parsed = createClipSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: trMsg(tr, parsed.error.issues[0]?.message ?? tx("ข้อมูลไม่ถูกต้อง")) }, { status: 400 });
  const { slug, title, htmlPath, fileSize } = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("animation_clips")
    .insert({ slug, title, html_path: htmlPath, file_size: fileSize })
    .select("id, slug, title, html_path, file_size, created_at, updated_at")
    .single();

  if (error) {
    if (isMissingTable(error)) return NextResponse.json({ error: tr(MISSING_TABLE) }, { status: 503 });
    if (error.code === "23505")
      return NextResponse.json({ error: tr("มีคลิปที่ใช้ Slug นี้แล้ว กรุณาตั้ง Slug ใหม่") }, { status: 409 });
    return NextResponse.json({ error: tr("เพิ่มคลิปไม่สำเร็จ กรุณาลองอีกครั้ง") }, { status: 400 });
  }
  return NextResponse.json({ ok: true, clip: data });
}

export async function DELETE(request: Request) {
  const tr = await getTr();
  const denied = await guard(tr);
  if (denied) return denied;

  const parsed = deleteClipSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: tr("ข้อมูลไม่ถูกต้อง") }, { status: 400 });
  const { slug } = parsed.data;

  const supabase = await createClient();
  const { data: clip, error: findError } = await supabase
    .from("animation_clips")
    .select("id, html_path")
    .eq("slug", slug)
    .maybeSingle();
  if (findError) {
    if (isMissingTable(findError)) return NextResponse.json({ error: tr(MISSING_TABLE) }, { status: 503 });
    return NextResponse.json({ error: tr("ลบไม่สำเร็จ กรุณาลองอีกครั้ง") }, { status: 400 });
  }
  if (!clip) return NextResponse.json({ error: tr("ไม่พบคลิปนี้ (อาจถูกลบไปแล้ว)") }, { status: 404 });

  // ลำดับ: ไฟล์ -> โค้ดที่แก้ -> แถวรายการ ถ้าขั้นไหนพังจะหยุดและยังเหลือแถวรายการให้ลองลบซ้ำได้
  const { error: fileError } = await supabase.storage.from(CLIP_BUCKET).remove([clip.html_path]);
  if (fileError) return NextResponse.json({ error: tr("ลบไฟล์คลิปไม่สำเร็จ กรุณาลองอีกครั้ง") }, { status: 400 });

  const { error: draftError } = await supabase.from("animation_drafts").delete().eq("key", slug);
  if (draftError && !isMissingTable(draftError))
    return NextResponse.json({ error: tr("ลบโค้ดที่แก้ไว้ไม่สำเร็จ กรุณาลองอีกครั้ง") }, { status: 400 });

  const { error: rowError } = await supabase.from("animation_clips").delete().eq("id", clip.id);
  if (rowError) return NextResponse.json({ error: tr("ลบรายการคลิปไม่สำเร็จ กรุณาลองอีกครั้ง") }, { status: 400 });

  return NextResponse.json({ ok: true });
}
