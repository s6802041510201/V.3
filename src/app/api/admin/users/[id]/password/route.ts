// POST /api/admin/users/:id/password ออกรหัสผ่านชั่วคราวให้คนที่ลืมรหัสผ่าน (Admin เท่านั้น)
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { getTr } from "@/lib/i18n/server";
import { can, type RoleName } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { hasServiceKey, setTempPassword } from "@/lib/users-admin";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const tr = await getTr();
  const me = await getCurrentProfile();
  if (!me) return NextResponse.json({ error: tr("กรุณาเข้าสู่ระบบ") }, { status: 401 });
  if (!can(me.role, "users.manage")) return NextResponse.json({ error: tr("เฉพาะผู้ดูแลระบบที่จัดการผู้ใช้ได้") }, { status: 403 });
  if (!hasServiceKey()) return NextResponse.json({ error: tr("ยังไม่ได้ใส่กุญแจลับของ Supabase จึงสร้างบัญชีหรือตั้งรหัสผ่านไม่ได้") }, { status: 503 });
  const { id } = await params;
  // ของตัวเองให้ใช้ "เปลี่ยนรหัสผ่านของฉัน"
  if (!z.string().uuid().safeParse(id).success || id === me.id) return NextResponse.json({ error: tr("ข้อมูลไม่ถูกต้อง") }, { status: 400 });

  // ต้องเป็นบัญชีหลังบ้านจริง ไม่ใช่รหัสอะไรก็ได้ในระบบล็อกอิน
  const { data: user } = await (await createClient()).from("profiles").select("email,roles(name)").eq("id", id).maybeSingle<{ email: string; roles: { name: RoleName } | null }>();
  if (!user) return NextResponse.json({ error: tr("ไม่พบบัญชีนี้") }, { status: 404 });
  const password = await setTempPassword(id);
  if (!password) return NextResponse.json({ error: tr("ตั้งรหัสผ่านไม่สำเร็จ กรุณาลองอีกครั้ง") }, { status: 400 });
  return NextResponse.json({ login: { email: user.email, password, role: user.roles?.name ?? "editor" } }, { headers: { "Cache-Control": "no-store" } });
}
