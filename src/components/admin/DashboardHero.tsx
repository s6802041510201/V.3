// แถบหัวของแดชบอร์ด: ภาพ public/dashboard-banner.webp เป็นพื้นหลัง ข้อความวางบนพื้นที่ว่างด้านซ้ายของภาพ
// จอแคบหรือเปิดตัวอักษรใหญ่: ข้อความอยู่บน ภาพอยู่ล่าง (เปลี่ยนภาพได้โดยวางไฟล์ใหม่ทับ ขนาด 2139x436 เว้นด้านซ้ายไว้วางข้อความ)
import Icon from "@/components/ui/Icon";
import "./dashboard-hero.css";

export default function DashboardHero({ title, lead, asOf }: { title: string; lead: string; asOf: string }) {
  return (
    <div className="dash-wrap">
      <div className="dash-hero">
        <div className="dash-hero-text">
          <h1>{title}</h1>
          <p className="dash-hero-lead">{lead}</p>
          <span aria-hidden="true" className="dash-hero-rule" />
          <p className="dash-hero-date">
            <Icon name="calendar" size={18} />
            {asOf}
          </p>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- ภาพในเว็บเอง ย่อขนาดไว้แล้ว ไม่ต้องผ่าน next/image */}
        <img src="/dashboard-banner.webp" alt="" width={2139} height={436} className="dash-hero-img" />
      </div>
    </div>
  );
}
