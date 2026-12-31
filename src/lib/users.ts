// กติกาของบัญชีผู้ใช้หลังบ้าน ใช้ร่วมกันทั้งฟอร์มและ API
import { z } from "zod";
import { tx } from "@/lib/i18n/tr";
import type { RoleName } from "@/lib/permissions";

export const NAME_MAX = 100;
export type UserStatus = "active" | "suspended";
export type StaffUser = {
  id: string;
  email: string;
  name: string;
  role: RoleName;
  status: UserStatus;
  /** เข้าสู่ระบบล่าสุด: null = ยังไม่เคย · undefined = ไม่ทราบ (ยังไม่ได้ใส่กุญแจลับ) */
  lastSignIn?: string | null;
  /** เคยแก้ข้อมูลในเว็บ จึงลบไม่ได้ ให้ปิดบัญชีแทน */
  hasHistory: boolean;
};
/** รหัสผ่านชั่วคราวที่ส่งกลับมาแสดงครั้งเดียว ไม่ถูกเก็บไว้ที่ไหน */
export type NewLogin = { email: string; password: string; role: RoleName };

const name = z.string().trim().min(1, tx("กรุณาพิมพ์ชื่อ")).max(NAME_MAX, tx("ชื่อยาวเกิน 100 ตัวอักษร"));
const role = z.enum(["admin", "editor"]);

export const createUserSchema = z.object({ name, role, email: z.string().trim().toLowerCase().email(tx("รูปแบบอีเมลไม่ถูกต้อง")).max(200) });
export const updateUserSchema = z
  .object({ name: name.optional(), role: role.optional(), status: z.enum(["active", "suspended"]).optional() })
  .refine((v) => v.name !== undefined || v.role !== undefined || v.status !== undefined, tx("ไม่มีข้อมูลที่ต้องการแก้ไข"));
