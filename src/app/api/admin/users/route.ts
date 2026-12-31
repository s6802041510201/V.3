// POST /api/admin/users สร้างบัญชีหลังบ้านพร้อมรหัสผ่านชั่วคราว (Admin เท่านั้น)
import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { getTr } from "@/lib/i18n/server";
import { trMsg, tx } from "@/lib/i18n/tr";
import { can } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { createUserSchema } from "@/lib/users";
import { findAuthUser, hasServiceKey, MUST_CHANGE, setTempPassword, tempPassword } from "@/lib/users-admin";

export async function POST(request: Request) {
  const tr = await getTr();
  const me = await getCurrentProfile();
  if (!me) return NextResponse.json({ error: tr("กรุณาเข้าสู่ระบบ") }, { status: 401 });
  if (!can(me.role, "users.manage")) return NextResponse.json({ error: tr("เฉพาะผู้ดูแลระบบที่จัดการผู้ใช้ได้") }, { status: 403 });
  if (!hasServiceKey()) return NextResponse.json({ error: tr("ยังไม่ได้ใส่กุญแจลับของ Supabase จึงสร้างบัญชีหรือตั้งรหัสผ่านไม่ได้") }, { status: 503 });

  const parsed = createUserSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: trMsg(tr, parsed.error.issues[0]?.message ?? tx("ข้อมูลไม่ถูกต้อง")) }, { status: 400 });
  const { email, name, role } = parsed.data;

  const supabase = await createClient();
  const [{ data: taken }, { data: roleRow }] = await Promise.all([
    supabase.from("profiles").select("id").ilike("email", email.replace(/[\\%_]/g, "\\$&")).limit(1),
    supabase.from("roles").select("id").eq("name", role).maybeSingle<{ id: number }>(),
  ]);
  if (taken?.length) return NextResponse.json({ error: tr("อีเมลนี้มีบัญชีอยู่แล้ว") }, { status: 409 });
  const failed = NextResponse.json({ error: tr("สร้างบัญชีไม่สำเร็จ กรุณาลองอีกครั้ง") }, { status: 400 });
  if (!roleRow) return failed;

  const auth = createAdminClient().auth.admin;
  let password: string | null = tempPassword();
  let id: string | null = null;
  const created = await auth.createUser({ email, password, email_confirm: true, app_metadata: { [MUST_CHANGE]: true } });
  if (created.data.user) id = created.data.user.id;
  else {
    // มีบัญชีล็อกอินอยู่แล้วแต่ยังไม่มีบทบาท (เช่น เคยสร้างใน Supabase): ใช้บัญชีเดิมและออกรหัสผ่านใหม่
    id = created.error?.code === "email_exists" || created.error?.status === 422 ? await findAuthUser(email) : null;
    password = id ? await setTempPassword(id) : null;
  }
  if (!id || !password) return failed;

  const { error } = await supabase.from("profiles").insert({ id, email, name, role_id: roleRow.id });
  if (error) {
    if (created.data.user) await auth.deleteUser(id); // ไม่ทิ้งบัญชีครึ่ง ๆ กลาง ๆ ไว้
    return failed;
  }
  return NextResponse.json({ login: { email, password, role } }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
