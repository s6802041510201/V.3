import { SidebarArt } from "@/components/admin/CampusArt";
import "@/components/admin/panel-theme.css";
import LogoutButton from "@/components/admin/LogoutButton";
import DisplayControls from "@/components/ui/DisplayControls";
import { NAV_ITEMS } from "@/components/admin/nav";
import NavLinks from "@/components/admin/NavLinks";
import { ToastProvider } from "@/components/admin/ToastProvider";
import { requireProfile } from "@/lib/auth";
import { can, ROLE_LABEL } from "@/lib/permissions";
import SiteLogo from "@/components/SiteLogo";

import { getDict, getTr } from "@/lib/i18n/server";
// กลุ่มหน้าที่ต้องล็อกอิน: ตรวจซ้ำที่นี่ (ไม่พึ่ง proxy.ts อย่างเดียว) และตรวจบทบาทที่ใช้งานได้จริง
// โครง: แถบบน Navy (ชื่อระบบ + ผู้ใช้ + ออกจากระบบ) · เมนูข้างพื้นขาวแบ่งกลุ่ม มีภาพประกอบท้ายเมนู · พื้นที่ทำงานพื้นสว่าง
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const tr = await getTr();
  const { t } = await getDict();
  const profile = await requireProfile();
  const items = NAV_ITEMS.filter((i) => i.permission === null || can(profile.role, i.permission)).map(
    ({ href, label, ready, icon, group }) => ({ href, label, ready, icon, group }),
  );
  const [first, ...rest] = t.site.name.split(" ");

  return (
    <ToastProvider>
      <div className="flex min-h-screen flex-col">
        <header className="on-dark border-b-[3px] border-maksuk bg-band text-white">
          <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2 md:justify-end md:gap-x-3 md:px-6">
            <div className="flex items-center gap-2 sm:gap-3 md:mr-auto">
              <SiteLogo />
              <div className="wordmark leading-tight max-[429px]:hidden">
                <p className="font-heading text-base text-white sm:text-lg">
                  {first} <span className="text-orange-soft">{rest.join(" ")}</span>
                </p>
                <p className="hidden text-xs text-white/75 sm:block">{tr("ระบบจัดการเนื้อหา")}</p>
              </div>
            </div>
            <DisplayControls />
            {/* มือถือ: ชื่อผู้ใช้กับปุ่มออกอยู่แถวเดียวกันใต้โลโก้ */}
            <div className="flex w-full items-center justify-between gap-3 border-t border-white/15 pt-2 md:w-auto md:border-0 md:pt-0">
              <div className="min-w-0 leading-tight md:text-right">
                <p className="max-w-[12rem] truncate text-sm font-medium text-white">{profile.name}</p>
                <p className="text-xs text-white/75">{tr(ROLE_LABEL[profile.role])}</p>
              </div>
              <LogoutButton />
            </div>
          </div>
        </header>

        <div className="flex flex-1 flex-col md:flex-row">
          <aside className="panel-side border-b border-line bg-surface md:w-72 md:shrink-0 md:border-r md:border-b-0">
            <div className="px-3 py-2 md:sticky md:top-0 md:p-5">
              <NavLinks items={items} />
            </div>
            <SidebarArt className="sidebar-art" />
          </aside>
          <main id="main" className="min-w-0 flex-1 px-4 py-4 sm:py-8 md:px-10 md:py-10">
            <div className="mx-auto max-w-6xl">{children}</div>
          </main>
        </div>
      </div>
    </ToastProvider>
  );
}
