// POST /api/admin/faqs เพิ่มคำถาม (Teacher เพิ่มได้เฉพาะฉบับร่าง ฐานข้อมูลบังคับซ้ำอีกชั้น)
import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { faqSchema } from "@/lib/faq";
import { getTr } from "@/lib/i18n/server";
import { trMsg, tx } from "@/lib/i18n/tr";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const tr = await getTr();
  const profile = await getCurrentProfile();
  if (!profile) return NextResponse.json({ error: tr("กรุณาเข้าสู่ระบบ") }, { status: 401 });
  if (!can(profile.role, "faqs.edit")) return NextResponse.json({ error: tr("บัญชีนี้ไม่มีสิทธิ์จัดการ FAQ") }, { status: 403 });

  const parsed = faqSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: trMsg(tr, parsed.error.issues[0]?.message ?? tx("ข้อมูลไม่ถูกต้อง")) }, { status: 400 });

  const supabase = await createClient();
  const { data: last } = await supabase.from("faqs").select("sort_order").order("sort_order", { ascending: false }).limit(1).maybeSingle<{ sort_order: number }>();
  const { data, error } = await supabase
    .from("faqs")
    .insert({ ...parsed.data, is_published: parsed.data.is_published && can(profile.role, "faqs.publish"), sort_order: (last?.sort_order ?? 0) + 1 })
    .select("id")
    .single();
  if (error) return NextResponse.json({ error: tr("บันทึกคำถามไม่สำเร็จ กรุณาลองอีกครั้ง") }, { status: 400 });
  return NextResponse.json({ ok: true, id: data.id }, { status: 201 });
}
