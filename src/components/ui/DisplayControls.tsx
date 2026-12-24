"use client";

// กลุ่มปุ่มปรับการแสดงผลที่วางได้ทุกหน้า (ใช้ในหลังบ้าน Admin/Teacher และหน้าล็อกอิน)
//  - ปุ่มภาษา (ไทย/EN) สลับทันที
//  - ปุ่มธีม สว่าง/มืด สลับทันที
//  - เมนู "ตั้งค่า": เลือกธีม "ตามระบบ" (ตามโหมดสว่าง/มืดของเครื่อง) ขนาดตัวอักษร และความคมชัดสูง
// ค่าที่ตั้งใช้ร่วมกับฝั่งนักศึกษา (ภาษาเก็บใน cookie, ธีมและขนาดตัวอักษรเก็บในเครื่อง)
import A11yMenu from "@/components/student/A11yMenu";
import { LangQuickToggle, ThemeQuickToggle } from "@/components/student/QuickToggles";

export default function DisplayControls() {
  return (
    <div className="flex items-center gap-2">
      <LangQuickToggle />
      <ThemeQuickToggle />
      <A11yMenu />
    </div>
  );
}
