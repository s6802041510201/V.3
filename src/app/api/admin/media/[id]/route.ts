// PUT    /api/admin/media/:id  แก้ไขสื่อ (Admin แก้ได้ทุกสถานะ, Editor แก้ได้เฉพาะฉบับร่าง)
//        ถ้ามีคนอื่นบันทึกไปหลังจากเปิดหน้านี้ ตอบ 409 พร้อมชื่อและเวลา (ส่ง expected_updated_at มาเทียบ)
// DELETE /api/admin/media/:id  ย้ายไปถังขยะ  ?permanent=1 ลบถาวรจากถังขยะ (Admin เท่านั้น)
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { getClip, purgeMedia, staffName } from "@/lib/clips-admin";
import { buildMediaRow, mapDbError, type ExistingMedia } from "@/lib/media-server";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { trMsg } from "@/lib/i18n/tr";
import { firstIssues, mediaInputSchema } from "@/lib/validators";

import { getTr } from "@/lib/i18n/server";
const IdSchema = z.string().uuid();
type Existing = ExistingMedia & { updated_at: string; updated_by: string | null };

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(request: Request, { params }: Ctx) {
  const tr = await getTr();
  const profile = await getCurrentProfile();
  if (!profile) return NextResponse.json({ error: tr("กรุณาเข้าสู่ระบบ") }, { status: 401 });
  if (!can(profile.role, "media.edit"))
    return NextResponse.json({ error: tr("บัญชีนี้ไม่มีสิทธิ์แก้ไขสื่อ") }, { status: 403 });

  const { id } = await params;
  if (!IdSchema.safeParse(id).success)
    return NextResponse.json({ error: tr("รหัสสื่อไม่ถูกต้อง") }, { status: 400 });

  const body = await request.json().catch(() => null);
  const parsed = mediaInputSchema.safeParse(body);
  const expected = z.string().max(40).nullish().catch(null).parse(body?.expected_updated_at);
  if (!parsed.success)
    return NextResponse.json({ error: firstIssues(parsed.error, 3, (m) => trMsg(tr, m)) }, { status: 400 });

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("media")
    .select("status, publish_at, deleted_at, updated_at, updated_by")
    .eq("id", id)
    .maybeSingle<Existing>();
  if (!existing || existing.deleted_at)
    return NextResponse.json({ error: tr("ไม่พบสื่อนี้ (อาจถูกลบไปแล้ว)") }, { status: 404 });

  if (profile.role === "editor" && existing.status !== "draft")
    return NextResponse.json(
      { error: tr("บทบาท Teacher แก้ไขได้เฉพาะสื่อที่เป็นฉบับร่าง") },
      { status: 403 },
    );

  const conflict = async (now: Existing) =>
    NextResponse.json({ error: "", conflict: true, updated_at: now.updated_at, by: await staffName(supabase, now.updated_by) }, { status: 409 });
  if (expected && existing.updated_at !== expected) return conflict(existing);

  const clip = await getClip(supabase, parsed.data.clip_id);
  const built = buildMediaRow(parsed.data, profile.role, existing, !!clip?.published_path);
  if ("error" in built) return NextResponse.json({ error: tr(built.error) }, { status: 400 });

  // เทียบเวลาในคำสั่งเดียวกับที่บันทึก จึงไม่มีช่วงให้สองคนทับกัน
  let update = supabase.from("media").update(built.row).eq("id", id).is("deleted_at", null);
  if (expected) update = update.eq("updated_at", expected);
  const { data, error } = await update.select("id");
  if (error) {
    const m = mapDbError(error);
    return NextResponse.json({ error: tr(m.message), field: m.field }, { status: m.status });
  }
  // RLS ปฏิเสธแบบเงียบ (ไม่ error แต่ไม่มีแถวถูกแก้) -> แจ้งว่าไม่มีสิทธิ์
  if (!data || data.length === 0) {
    const { data: now } = await supabase.from("media").select("status, publish_at, deleted_at, updated_at, updated_by").eq("id", id).maybeSingle<Existing>();
    if (now && !now.deleted_at && expected && now.updated_at !== expected) return conflict(now);
    return NextResponse.json({ error: tr("บัญชีนี้ไม่มีสิทธิ์แก้ไขสื่อนี้") }, { status: 403 });
  }

  return NextResponse.json({ ok: true, id });
}

export async function DELETE(request: Request, { params }: Ctx) {
  const tr = await getTr();
  const profile = await getCurrentProfile();
  if (!profile) return NextResponse.json({ error: tr("กรุณาเข้าสู่ระบบ") }, { status: 401 });
  if (!can(profile.role, "media.delete"))
    return NextResponse.json({ error: tr("เฉพาะผู้ดูแลระบบที่ลบสื่อได้") }, { status: 403 });

  const { id } = await params;
  if (!IdSchema.safeParse(id).success)
    return NextResponse.json({ error: tr("รหัสสื่อไม่ถูกต้อง") }, { status: 400 });

  const supabase = await createClient();
  if (new URL(request.url).searchParams.get("permanent") === "1") {
    if (!(await purgeMedia(supabase, id))) return NextResponse.json({ error: tr("ลบถาวรไม่สำเร็จ (ต้องอยู่ในถังขยะก่อน และต้องรัน clips.sql แล้ว)") }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  const { data, error } = await supabase
    .from("media")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .is("deleted_at", null)
    .select("id");
  if (error) {
    const m = mapDbError(error);
    return NextResponse.json({ error: tr(m.message), field: m.field }, { status: m.status });
  }
  if (!data || data.length === 0)
    return NextResponse.json({ error: tr("ไม่พบสื่อนี้ (อาจถูกลบไปแล้ว)") }, { status: 404 });

  return NextResponse.json({ ok: true });
}
