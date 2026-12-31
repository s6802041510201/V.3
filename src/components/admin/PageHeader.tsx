// หัวหน้าของทุกหน้าในหลังบ้าน (ยกเว้นแดชบอร์ด): ไอคอนของเมนู · ลิงก์ย้อนกลับ (ถ้ามี) · หัวข้อ · คำอธิบาย · ปุ่มด้านขวา
// สีไล่ฟ้าแบบเดียวกับการ์ด "ตั้งเวลาไว้" ในแดชบอร์ด (สีอยู่ใน panel-theme.css)
import Link from "next/link";
import type { NavIconName } from "@/components/admin/nav";
import { NavIcon } from "@/components/admin/NavLinks";

export default function AdminPageHeader({
  icon,
  title,
  description,
  back,
  actions,
}: {
  icon: NavIconName;
  title: React.ReactNode;
  description?: React.ReactNode;
  back?: { href: string; label: string };
  actions?: React.ReactNode;
}) {
  return (
    <div className="page-bar stat-blue mb-4 sm:mb-8">
      <span className="stat-icon">
        <NavIcon name={icon} size={28} />
      </span>
      <div className="page-bar-text">
        {back ? (
          <Link
            href={back.href}
            className="mb-1 inline-flex min-h-11 items-center text-sm font-medium text-muted underline-offset-4 hover:text-navy hover:underline"
          >
            ← {back.label}
          </Link>
        ) : null}
        <h1 className="text-2xl sm:text-3xl">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-sm text-muted sm:mt-2 sm:text-base">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-3">{actions}</div> : null}
    </div>
  );
}
