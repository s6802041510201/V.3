// หน้าคิวอาร์โค้ด (Admin และ Teacher): เลือกหน้าเว็บแล้วดาวน์โหลดคิวอาร์ไปใส่โปสเตอร์ สไลด์ หรือป้าย
import AdminPageHeader from "@/components/admin/PageHeader";
import QrManager, { type QrTarget } from "@/components/admin/QrManager";
import { requirePermission } from "@/lib/auth";
import { getAllSummaries } from "@/lib/public-data";
import { publicSiteUrl } from "@/lib/site-url";

import { getTr } from "@/lib/i18n/server";
export async function generateMetadata() {
  const tr = await getTr();
  return { title: tr("คิวอาร์โค้ด | รอบรู้ มจพ.") };
}

export default async function QrPage() {
  const tr = await getTr();
  await requirePermission("media.view");
  const quests = await getAllSummaries().catch(() => null);
  const targets: QrTarget[] = [
    { path: "/", title: tr("หน้าแรกของเว็บไซต์"), fileName: "kmutnb-guide" },
    { path: "/topics", title: tr("หน้ารวมหัวข้อทั้งหมด"), fileName: "kmutnb-guide-topics" },
    ...(quests ?? []).map((q) => ({
      path: `/topic/${q.slug}`,
      title: tr("หัวข้อ {no} · {title}", { no: q.episode_no, title: q.title }),
      fileName: `kmutnb-guide-${q.slug}`,
    })),
  ];
  return (
    <div>
      <AdminPageHeader
        icon="qr"
        title={tr("คิวอาร์โค้ด")}
        description={tr("ดาวน์โหลดคิวอาร์ไปใส่โปสเตอร์ สไลด์ หรือป้าย ให้นักศึกษาสแกนเข้าเว็บได้ทันที")}
      />
      <QrManager targets={targets} base={publicSiteUrl()} loadFailed={quests === null} />
    </div>
  );
}
