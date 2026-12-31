// PATCH /api/admin/users/:id แก้ชื่อ บทบาท หรือปิด/เปิดบัญชี · DELETE ลบบัญชีที่ยังไม่เคยแก้อะไร (Admin เท่านั้น)
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { getTr } from "@/lib/i18n/server";
import { trMsg, tx } from "@/lib/i18n/tr";
import { can } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { updateUserSchema } from "@/lib/users";
import { hasServiceKey } from "@/lib/users-admin";

type Ctx = { params: Promise<{ id: string }> };
const idSchema = z.string().uuid();

export async function PATCH(request: Request, { params }: Ctx) {
  const tr = await getTr();
  const me = await getCurrentProfile();
  if (!me) return NextResponse.json({ error: tr("กรุณาเข้าสู่ระบบ") }, { status: 401 });
  if (!can(me.role, "users.manage")) return NextResponse.json({ error: tr("เฉพาะผู้ดูแลระบบที่จัดการผู้ใช้ได้") }, { status: 403 });

  const { id } = await params;
  const parsed = updateUserSchema.safeParse(await request.json().catch(() => null));
  if (!idSchema.safeParse(id).success || !parsed.success)
    return NextResponse.json({ error: trMsg(tr, parsed.error?.issues[0]?.message ?? tx("ข้อมูลไม่ถูกต้อง")) }, { status: 400 });
  const { role, ...rest } = parsed.data;
  // กันล็อกตัวเองออกจากระบบ และทำให้เหลือ Admin อย่างน้อยหนึ่งคนเสมอ
  if (id === me.id && ((role && role !== me.role) || rest.status === "suspended")) return NextResponse.json({ error: tr("เปลี่ยนบทบาทหรือปิดบัญชีของตัวเองไม่ได้ ให้ Admin คนอื่นทำแทน") }, { status: 400 });

  const supabase = await createClient();
  const { data: roleRow } = role ? await supabase.from("roles").select("id").eq("name", role).maybeSingle<{ id: number }>() : { data: null };
  if (role && !roleRow) return NextResponse.json({ error: tr("ข้อมูลไม่ถูกต้อง") }, { status: 400 });
  const { data, error } = await supabase
    .from("profiles")
    .update({ ...rest, ...(roleRow ? { role_id: roleRow.id } : {}) })
    .eq("id", id)
    .select("id");
  if (error) return NextResponse.json({ error: tr("บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง") }, { status: 400 });
  if (!data?.length) return NextResponse.json({ error: tr("ไม่พบบัญชีนี้") }, { status: 404 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, { params }: Ctx) {
  const tr = await getTr();
  const me = await getCurrentProfile();
  if (!me) return NextResponse.json({ error: tr("กรุณาเข้าสู่ระบบ") }, { status: 401 });
  if (!can(me.role, "users.manage")) return NextResponse.json({ error: tr("เฉพาะผู้ดูแลระบบที่จัดการผู้ใช้ได้") }, { status: 403 });
  const { id } = await params;
  if (!idSchema.safeParse(id).success || id === me.id) return NextResponse.json({ error: tr("ข้อมูลไม่ถูกต้อง") }, { status: 400 });
  if (!hasServiceKey()) return NextResponse.json({ error: tr("ยังไม่ได้ใส่กุญแจลับของ Supabase จึงสร้างบัญชีหรือตั้งรหัสผ่านไม่ได้") }, { status: 503 });

  const supabase = await createClient();
  const { count, error: countError } = await supabase.from("audit_logs").select("id", { count: "exact", head: true }).eq("actor_id", id);
  // ถ้าลบคนที่เคยแก้งาน ประวัติจะไม่รู้ว่าใครทำ
  if (countError || count) return NextResponse.json({ error: tr("บัญชีนี้เคยแก้ข้อมูลในเว็บแล้ว ให้ใช้ “ปิดบัญชี” แทน เพื่อให้ประวัติยังบอกได้ว่าใครทำอะไร") }, { status: 409 });

  const { data, error } = await supabase.from("profiles").delete().eq("id", id).select("id");
  if (error) return NextResponse.json({ error: tr("ลบบัญชีไม่สำเร็จ กรุณาลองอีกครั้ง") }, { status: 400 });
  if (!data?.length) return NextResponse.json({ error: tr("ไม่พบบัญชีนี้") }, { status: 404 });
  // ถ้าขั้นนี้พลาด บัญชีจะเหลือแต่ชื่อล็อกอินที่ไม่มีสิทธิ์อะไร และเพิ่มกลับด้วยอีเมลเดิมได้
  await createAdminClient().auth.admin.deleteUser(id);
  return NextResponse.json({ ok: true });
}
