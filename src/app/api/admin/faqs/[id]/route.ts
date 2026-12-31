// PUT /api/admin/faqs/:id แก้คำถาม · DELETE ลบถาวร (Admin เท่านั้น)
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { type FaqInput, faqUpdateSchema, sameFaq } from "@/lib/faq";
import { getTr } from "@/lib/i18n/server";
import { trMsg, tx } from "@/lib/i18n/tr";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

type Ctx = { params: Promise<{ id: string }> };
const idSchema = z.string().uuid();

export async function PUT(request: Request, { params }: Ctx) {
  const tr = await getTr();
  const profile = await getCurrentProfile();
  if (!profile) return NextResponse.json({ error: tr("กรุณาเข้าสู่ระบบ") }, { status: 401 });
  if (!can(profile.role, "faqs.edit")) return NextResponse.json({ error: tr("บัญชีนี้ไม่มีสิทธิ์จัดการ FAQ") }, { status: 403 });

  const { id } = await params;
  const parsed = faqUpdateSchema.safeParse(await request.json().catch(() => null));
  if (!idSchema.safeParse(id).success || !parsed.success)
    return NextResponse.json({ error: trMsg(tr, parsed.error?.issues[0]?.message ?? tx("ข้อมูลไม่ถูกต้อง")) }, { status: 400 });
  const { base, ...input } = parsed.data;

  const supabase = await createClient();
  const { data: now } = await supabase.from("faqs").select("question,answer,category,media_id,is_published").eq("id", id).maybeSingle<FaqInput>();
  if (!now) return NextResponse.json({ error: tr("ไม่พบคำถามนี้ อาจถูกลบไปแล้ว") }, { status: 404 });
  const publisher = can(profile.role, "faqs.publish");
  // เหมือนสื่อ: Teacher แก้ได้เฉพาะฉบับร่าง
  if (!publisher && now.is_published) return NextResponse.json({ error: tr("คำถามนี้เผยแพร่แล้ว ให้ผู้ดูแลระบบ (Admin) เป็นคนแก้") }, { status: 403 });
  if (base && !sameFaq(base, now)) return NextResponse.json({ error: tr("มีคนแก้คำถามนี้ไปก่อนแล้ว"), conflict: true }, { status: 409 });

  const { data, error } = await supabase.from("faqs").update({ ...input, is_published: publisher ? input.is_published : now.is_published }).eq("id", id).select("id");
  if (error || !data?.length) return NextResponse.json({ error: tr("บันทึกคำถามไม่สำเร็จ กรุณาลองอีกครั้ง") }, { status: 400 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, { params }: Ctx) {
  const tr = await getTr();
  const profile = await getCurrentProfile();
  if (!profile) return NextResponse.json({ error: tr("กรุณาเข้าสู่ระบบ") }, { status: 401 });
  if (!can(profile.role, "faqs.delete")) return NextResponse.json({ error: tr("เฉพาะผู้ดูแลระบบที่ลบคำถามได้") }, { status: 403 });

  const { id } = await params;
  if (!idSchema.safeParse(id).success) return NextResponse.json({ error: tr("ข้อมูลไม่ถูกต้อง") }, { status: 400 });
  const { data, error } = await (await createClient()).from("faqs").delete().eq("id", id).select("id");
  if (error) return NextResponse.json({ error: tr("ลบคำถามไม่สำเร็จ กรุณาลองอีกครั้ง") }, { status: 400 });
  if (!data?.length) return NextResponse.json({ error: tr("ไม่พบคำถามนี้ อาจถูกลบไปแล้ว") }, { status: 404 });
  return NextResponse.json({ ok: true });
}
