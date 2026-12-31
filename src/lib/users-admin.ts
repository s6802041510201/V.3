import "server-only";
// งานบัญชีที่ต้องใช้กุญแจลับของ Supabase (สร้างบัญชี ตั้งรหัสผ่าน ลบบัญชี)
// เรียกได้เฉพาะใน API หลังตรวจแล้วว่าผู้เรียกเป็น Admin · การแก้ตาราง profiles ใช้สิทธิ์ของ Admin คนนั้นเอง ประวัติจึงมีชื่อคนทำ
import { randomInt } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

export const hasServiceKey = (): boolean => !!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

/** ติดไว้กับบัญชีที่ใช้รหัสผ่านชั่วคราว: เข้าหลังบ้านไม่ได้จนกว่าจะตั้งรหัสผ่านเอง */
export const MUST_CHANGE = "must_change_password";

const SETS = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnpqrstuvwxyz", "23456789"]; // ตัดตัวที่อ่านสับสน เช่น 0/O 1/l/I

/** เช่น "Kf7m-Rq4t-Hw9x" มีตัวใหญ่ ตัวเล็ก ตัวเลข และขีดเสมอ */
export function tempPassword(): string {
  const all = SETS.join("");
  const chars = [...SETS.map((s) => s[randomInt(s.length)]), ...Array.from({ length: 9 }, () => all[randomInt(all.length)])];
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("").replace(/(.{4})(?=.)/g, "$1-");
}

export async function setTempPassword(userId: string): Promise<string | null> {
  const password = tempPassword();
  const { error } = await createAdminClient().auth.admin.updateUserById(userId, { password, email_confirm: true, app_metadata: { [MUST_CHANGE]: true } });
  return error ? null : password;
}

/** เวลาเข้าสู่ระบบล่าสุดของทุกบัญชี (undefined = อ่านไม่ได้) */
export async function lastSignIns(): Promise<Map<string, string | null> | undefined> {
  if (!hasServiceKey()) return undefined;
  const { data, error } = await createAdminClient().auth.admin.listUsers({ perPage: 1000 });
  return error ? undefined : new Map(data.users.map((u) => [u.id, u.last_sign_in_at ?? null]));
}

export async function findAuthUser(email: string): Promise<string | null> {
  const { data } = await createAdminClient().auth.admin.listUsers({ perPage: 1000 });
  return data.users.find((u) => u.email?.toLowerCase() === email)?.id ?? null;
}
