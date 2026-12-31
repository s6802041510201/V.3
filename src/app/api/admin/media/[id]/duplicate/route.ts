// POST /api/admin/media/:id/duplicate  ทำสำเนาสื่อเป็นฉบับร่างใหม่ (Admin, Teacher)
// เลขด่านใหม่ = เลขสูงสุดที่ใช้อยู่ + 1, slug = "<slug>-copy" (ชนก็ต่อ -2, -3 ...)
// ไฟล์วิดีโอ/ซับ/ปก ใช้ path เดียวกับต้นฉบับ (ไม่คัดลอกไฟล์จริง ประหยัดพื้นที่ 1 GB) ส่วนคลิปที่แก้ได้คัดลอกเป็นของตัวเอง
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { copyClip, getClip } from "@/lib/clips-admin";
import { copySlug, copyTitle, mapDbError } from "@/lib/media-server";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

import { getTr } from "@/lib/i18n/server";
type Ctx = { params: Promise<{ id: string }> };

const COPY_FIELDS = ["description", "category", "video_169_path", "video_916_path", "subtitle_path", "cover_path", "duration_sec", "chapters", "sources", "contacts"];

type Source = {
  slug: string;
  title: string;
  deleted_at: string | null;
  clip_id?: string | null;
} & Record<string, unknown>;

export async function POST(_request: Request, { params }: Ctx) {
  const tr = await getTr();
  const profile = await getCurrentProfile();
  if (!profile) return NextResponse.json({ error: tr("กรุณาเข้าสู่ระบบ") }, { status: 401 });
  if (!can(profile.role, "media.create"))
    return NextResponse.json({ error: tr("บัญชีนี้ไม่มีสิทธิ์เพิ่มสื่อ") }, { status: 403 });

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success)
    return NextResponse.json({ error: tr("รหัสสื่อไม่ถูกต้อง") }, { status: 400 });

  const supabase = await createClient();
  const { data: src } = await supabase.from("media").select("*").eq("id", id).maybeSingle<Source>();
  if (!src || src.deleted_at)
    return NextResponse.json({ error: tr("ไม่พบสื่อนี้ (อาจถูกลบไปแล้ว)") }, { status: 404 });

  const content: Record<string, unknown> = Object.fromEntries(COPY_FIELDS.map((k) => [k, src[k]]));
  // คลิปต้องคัดลอกจริง ไม่อย่างนั้นแก้สำเนาแล้วต้นฉบับเปลี่ยนตาม
  const clip = await getClip(supabase, src.clip_id);
  if (clip) {
    const copy = await copyClip(supabase, clip);
    if (!copy) return NextResponse.json({ error: tr("คัดลอกคลิปไม่สำเร็จ ลองอีกครั้ง") }, { status: 400 });
    content.clip_id = copy;
  }

  // ลองได้สูงสุด 5 ครั้ง เผื่อมีคนสร้างพร้อมกันจนเลขด่าน/slug ชน
  let slugAttempt = 1;
  for (let i = 0; i < 5; i++) {
    const { data: top } = await supabase
      .from("media")
      .select("episode_no")
      .is("deleted_at", null)
      .order("episode_no", { ascending: false })
      .limit(1)
      .maybeSingle<{ episode_no: number }>();
    const episode_no = (top?.episode_no ?? 0) + 1;
    if (episode_no > 99)
      return NextResponse.json({ error: tr("หมายเลขหัวข้อเต็มแล้ว (สูงสุด 99) ทำสำเนาไม่ได้") }, { status: 400 });

    const row = {
      ...content,
      episode_no,
      slug: copySlug(src.slug, slugAttempt),
      title: copyTitle(src.title),
      status: "draft" as const,
      publish_at: null,
      unpublish_at: null,
    };
    const { data, error } = await supabase.from("media").insert(row).select("id").single();
    if (!error) return NextResponse.json({ ok: true, id: data.id, episode_no }, { status: 201 });

    const msg = `${error.message ?? ""} ${error.details ?? ""}`;
    if (error.code === "23505" && msg.includes("media_slug_uq")) {
      slugAttempt += 1;
      continue;
    }
    if (error.code === "23505") continue; // เลขด่านชน -> คำนวณใหม่
    const m = mapDbError(error);
    return NextResponse.json({ error: tr(m.message) }, { status: m.status });
  }
  return NextResponse.json({ error: tr("ทำสำเนาไม่สำเร็จ กรุณาลองใหม่อีกครั้ง") }, { status: 409 });
}
