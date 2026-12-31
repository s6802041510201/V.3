// POST /api/auth/reset-password  { password }
// ต้องมีเซสชันจากลิงก์ในอีเมล (ผ่าน /auth/callback แล้ว)
import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { hasServiceKey, MUST_CHANGE } from "@/lib/users-admin";

import { getTr } from "@/lib/i18n/server";
import { tx, trMsg } from "@/lib/i18n/tr";
const Body = z.object({
  password: z.string().min(8, tx("รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร")).max(72, tx("รหัสผ่านยาวเกินไป")),
});

export async function POST(request: Request) {
  const tr = await getTr();
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: trMsg(tr, parsed.error.issues[0]?.message ?? tx("ข้อมูลไม่ถูกต้อง")) },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { error: tr("ลิงก์หมดอายุหรือไม่ถูกต้อง กรุณาขอลิงก์ใหม่") },
      { status: 401 },
    );
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return NextResponse.json(
      { error: tr("ตั้งรหัสผ่านใหม่ไม่สำเร็จ กรุณาลองใหม่หรือขอลิงก์ใหม่") },
      { status: 400 },
    );
  }
  // ตั้งรหัสผ่านเองแล้ว ปลดเครื่องหมายรหัสผ่านชั่วคราว
  if (user.app_metadata?.[MUST_CHANGE]) {
    const cleared = hasServiceKey() ? await createAdminClient().auth.admin.updateUserById(user.id, { app_metadata: { [MUST_CHANGE]: false } }) : null;
    if (!cleared || cleared.error) return NextResponse.json({ error: tr("ตั้งรหัสผ่านใหม่แล้ว แต่ระบบยังปลดล็อกบัญชีไม่ได้ กรุณากดบันทึกอีกครั้ง หรือแจ้งผู้ดูแลระบบ") }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
