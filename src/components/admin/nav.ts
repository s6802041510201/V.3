// รายการเมนูหลังบ้าน แสดงเฉพาะเมนูที่บทบาทนั้นมีสิทธิ์
// ready = false -> แสดงเป็นสีเทา "เร็ว ๆ นี้" (หน้ายังไม่ได้สร้าง) เปลี่ยนเป็น true เมื่อทำหน้านั้นเสร็จ
// group = หัวข้อกลุ่มในเมนูข้าง (null = อยู่บนสุดไม่มีหัวข้อ)
import type { Permission } from "@/lib/permissions";

import { tx } from "@/lib/i18n/tr";
export type NavIconName = "dashboard" | "library" | "plus" | "trash" | "playlist" | "faq" | "users" | "history" | "film";

export type NavItem = {
  href: string;
  label: string;
  icon: NavIconName;
  group: string | null;
  permission: Permission | null; // null = ทุกบทบาทเห็น
  ready: boolean;
};

export const NAV_ITEMS: NavItem[] = [
  { href: "/admin", label: tx("แดชบอร์ด"), icon: "dashboard", group: null, permission: null, ready: true },
  { href: "/admin/media", label: tx("คลังสื่อ"), icon: "library", group: tx("เนื้อหา"), permission: "media.view", ready: true },
  { href: "/admin/media/new", label: tx("เพิ่มสื่อ"), icon: "plus", group: tx("เนื้อหา"), permission: "media.create", ready: true },
  { href: "/admin/playlists", label: "Playlist", icon: "playlist", group: tx("เนื้อหา"), permission: "playlists.manage", ready: true },
  { href: "/admin/animation", label: tx("แอนิเมชัน"), icon: "film", group: tx("เนื้อหา"), permission: "animation.manage", ready: true },
  { href: "/admin/faqs", label: "FAQ", icon: "faq", group: tx("เนื้อหา"), permission: "faqs.edit", ready: false },
  { href: "/admin/media/trash", label: tx("ถังขยะ"), icon: "trash", group: tx("เนื้อหา"), permission: "media.delete", ready: true },
  { href: "/admin/users", label: tx("ผู้ใช้"), icon: "users", group: tx("ระบบ"), permission: "users.manage", ready: false },
  { href: "/admin/audit", label: tx("ประวัติการแก้ไข"), icon: "history", group: tx("ระบบ"), permission: "audit.view", ready: false },
];
