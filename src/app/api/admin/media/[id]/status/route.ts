// POST /api/admin/media/:id/status  เปลี่ยนสถานะด่วนจากรายการสื่อ (Admin เท่านั้น)
//   body { action: "publish_now" }  เผยแพร่ทันที (ต้องมีคลิปที่บันทึกแล้วหรือวิดีโอ)
//   body { action: "unpublish" }    ยกเลิกเผยแพร่ -> กลับเป็นฉบับร่าง (นักศึกษามองไม่เห็นทันที)
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { getClip } from "@/lib/clips-admin";
import { mapDbError } from "@/lib/media-server";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

import { getTr } from "@/lib/i18n/server";
type Ctx = { params: Promise<{ id: string }> };

const BodySchema = z.object({ action: z.enum(["publish_now", "unpublish"]) });

type Existing = {
  status: "draft" | "scheduled" | "published";
  publish_at: string | null;
  unpublish_at: string | null;
  video_169_path: string | null;
  video_916_path: string | null;
  deleted_at: string | null;
  clip_id?: string | null;
};

export async function POST(request: Request, { params }: Ctx) {
  const tr = await getTr();
  const profile = await getCurrentProfile();
  if (!profile) return NextResponse.json({ error: tr("กรุณาเข้าสู่ระบบ") }, { status: 401 });
  if (!can(profile.role, "media.publish"))
    return NextResponse.json({ error: tr("เฉพาะผู้ดูแลระบบที่เผยแพร่หรือยกเลิกเผยแพร่ได้") }, { status: 403 });

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success)
    return NextResponse.json({ error: tr("รหัสสื่อไม่ถูกต้อง") }, { status: 400 });
  const body = BodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: tr("คำสั่งไม่ถูกต้อง") }, { status: 400 });

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("media")
    .select("*")
    .eq("id", id)
    .maybeSingle<Existing>();
  if (!existing || existing.deleted_at)
    return NextResponse.json({ error: tr("ไม่พบสื่อนี้ (อาจถูกลบไปแล้ว)") }, { status: 404 });

  let patch: Record<string, unknown>;
  if (body.data.action === "unpublish") {
    if (existing.status === "draft")
      return NextResponse.json({ error: tr("สื่อนี้เป็นฉบับร่างอยู่แล้ว") }, { status: 409 });
    patch = { status: "draft" };
  } else {
    const hasVideo = !!(existing.video_169_path || existing.video_916_path);
    if (!hasVideo && !(await getClip(supabase, existing.clip_id))?.published_path)
      return NextResponse.json(
        { error: tr("ต้องมีคลิปที่บันทึกแล้วหรือวิดีโอก่อนเผยแพร่ (เข้าไปที่หน้าแก้ไข)") },
        { status: 400 },
      );
    const now = new Date();
    // เคยเผยแพร่แล้ว (เช่นหมดอายุ) คงเวลาเริ่มเดิม; ฉบับร่าง/ตั้งเวลา เริ่มทันที
    const publishAt =
      existing.status === "published" && existing.publish_at ? existing.publish_at : now.toISOString();
    // เวลาหยุดเผยแพร่ที่ผ่านไปแล้วต้องล้าง ไม่เช่นนั้นสื่อจะหมดอายุทันที
    const unpublishAt =
      existing.unpublish_at && new Date(existing.unpublish_at) > now ? existing.unpublish_at : null;
    patch = { status: "published", publish_at: publishAt, unpublish_at: unpublishAt };
  }

  const { data, error } = await supabase
    .from("media")
    .update(patch)
    .eq("id", id)
    .is("deleted_at", null)
    .select("id");
  if (error) {
    const m = mapDbError(error);
    return NextResponse.json({ error: tr(m.message) }, { status: m.status });
  }
  if (!data || data.length === 0)
    return NextResponse.json({ error: tr("บัญชีนี้ไม่มีสิทธิ์แก้ไขสื่อนี้") }, { status: 403 });

  return NextResponse.json({ ok: true });
}
