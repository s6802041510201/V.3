// PUT /api/admin/faqs/order จัดลำดับคำถามใหม่ (Admin เท่านั้น เพราะมีผลกับหน้าที่นักศึกษาเห็นทันที)
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { getTr } from "@/lib/i18n/server";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({ ids: z.array(z.string().uuid()).min(1).max(500) });

export async function PUT(request: Request) {
  const tr = await getTr();
  const profile = await getCurrentProfile();
  if (!profile) return NextResponse.json({ error: tr("กรุณาเข้าสู่ระบบ") }, { status: 401 });
  if (!can(profile.role, "faqs.publish")) return NextResponse.json({ error: tr("เฉพาะผู้ดูแลระบบที่จัดลำดับได้") }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: tr("ข้อมูลไม่ถูกต้อง") }, { status: 400 });

  const supabase = await createClient();
  const { data: rows, error } = await supabase.from("faqs").select("id,sort_order").returns<{ id: string; sort_order: number }[]>();
  const known = new Map((rows ?? []).map((r) => [r.id, r.sort_order]));
  const ids = parsed.data.ids;
  if (error || new Set(ids).size !== ids.length || ids.length !== known.size || ids.some((id) => !known.has(id)))
    return NextResponse.json({ error: tr("รายการคำถามเปลี่ยนไปแล้ว กรุณารีเฟรชหน้าแล้วจัดลำดับใหม่") }, { status: 409 });

  // เขียนเฉพาะแถวที่ลำดับเปลี่ยน ประวัติการแก้ไขจะได้ไม่รก
  const results = await Promise.all(ids.flatMap((id, i) => (known.get(id) === i + 1 ? [] : [supabase.from("faqs").update({ sort_order: i + 1 }).eq("id", id)])));
  if (results.some((r) => r.error)) return NextResponse.json({ error: tr("จัดลำดับไม่สำเร็จ กรุณาลองอีกครั้ง") }, { status: 400 });
  return NextResponse.json({ ok: true });
}
