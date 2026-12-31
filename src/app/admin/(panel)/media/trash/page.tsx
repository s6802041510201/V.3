import AdminPageHeader from "@/components/admin/PageHeader";
import { PurgeButton, RestoreMediaButton } from "@/components/admin/MediaRowActions";
import { cardClass } from "@/components/ui/styles";
import { requirePermission } from "@/lib/auth";
import { trashDaysLeft } from "@/lib/clips";
import { getUnusedClips, purgeExpired } from "@/lib/clips-admin";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

import { getLang, getTr } from "@/lib/i18n/server";
export async function generateMetadata() {
  const tr = await getTr();
  return { title: tr("ถังขยะ | รอบรู้ มจพ.") };
}

type Row = { id: string; episode_no: number; title: string; deleted_at: string };

// ถังขยะ: เฉพาะ Admin (policy ในฐานข้อมูลก็ให้เฉพาะ Admin อ่านแถวที่ถูกลบได้)
export default async function TrashPage() {
  const tr = await getTr();
  const lang = await getLang();
  await requirePermission("media.delete");
  const supabase = await createClient();
  await purgeExpired(supabase);

  const { data, error } = await supabase
    .from("media")
    .select("id, episode_no, title, deleted_at")
    .not("deleted_at", "is", null)
    .order("deleted_at", { ascending: false })
    .returns<Row[]>();
  // คลิปที่เปลี่ยนออกจากหัวข้อ หรือเพิ่มแล้วไม่ได้บันทึกหัวข้อ (คลิป ICIT ที่มากับเว็บไม่ต้องลบ)
  const unused = await getUnusedClips(supabase);
  const clips = (unused ?? []).filter((c) => !c.builtin && c.unused_at);

  return (
    <div className="space-y-5">
      <AdminPageHeader
        icon="trash"
        back={{ href: "/admin/media", label: tr("กลับคลังสื่อ") }}
        title={tr("ถังขยะ")}
        description={tr("นักศึกษาไม่เห็นหัวข้อในนี้ กู้คืนได้ภายใน 30 วัน หลังจากนั้นระบบลบถาวรให้เอง")}
      />

      {error ? (
        <p role="alert" className="rounded-lg bg-red/10 px-5 py-4 text-sm text-red-strong">
          {tr("โหลดรายการไม่สำเร็จ กรุณาลองรีเฟรชหน้า")}
        </p>
      ) : null}

      {unused === null ? (
        <p role="note" className="rounded-lg border-[1.5px] border-orange-strong bg-surface p-4 text-sm text-ink">
          {tr("ต้องรันไฟล์ supabase/patches/clips.sql ฉบับล่าสุดใน Supabase ก่อน จึงจะลบถาวรได้")}
        </p>
      ) : null}

      <div className={`${cardClass} overflow-x-auto`}>
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="border-b border-line bg-canvas text-left text-muted">
            <tr>
              <th scope="col" className="px-5 py-3.5 font-semibold">{tr("หัวข้อ")}</th>
              <th scope="col" className="px-5 py-3.5 font-semibold">{tr("ชื่อเรื่อง")}</th>
              <th scope="col" className="px-5 py-3.5 font-semibold">{tr("ลบเมื่อ")}</th>
              <th scope="col" className="px-5 py-3.5"><span className="sr-only">{tr("การจัดการ")}</span></th>
            </tr>
          </thead>
          <tbody>
            {(data ?? []).map((m) => (
              <tr key={m.id} className="border-b border-line last:border-0 hover:bg-canvas">
                <td className="px-5 py-4 font-heading text-lg text-navy">{m.episode_no}</td>
                <td className="px-5 py-4">{m.title}</td>
                <td className="px-5 py-4 text-muted">
                  {formatDateTime(m.deleted_at, lang)}
                  {unused ? <span className="block">{tr("อีก {n} วันจะลบถาวรเอง", { n: trashDaysLeft(m.deleted_at) })}</span> : null}
                </td>
                <td className="px-5 py-4">
                  <div className="flex items-start justify-end gap-1">
                    <RestoreMediaButton id={m.id} />
                    {unused ? <PurgeButton kind="media" id={m.id} title={m.title} /> : null}
                  </div>
                </td>
              </tr>
            ))}
            {!error && (data ?? []).length === 0 ? (
              <tr>
                <td colSpan={4} className="px-5 py-12 text-center text-muted">
                  {tr("ถังขยะว่าง")}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {clips.length ? (
        <section aria-labelledby="unused-clips">
          <h2 id="unused-clips" className="text-lg">
            {tr("คลิปที่ไม่ได้อยู่ในหัวข้อไหน")}
          </h2>
          <p className="mt-1 text-sm text-muted">{tr("ถ้าอยากใช้ต่อ เลือกได้จากช่องคลิปในหน้าหัวข้อ")}</p>
          <ul className={`${cardClass} mt-3 divide-y divide-line`}>
            {clips.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                <span className="min-w-0 break-words text-ink">
                  {c.title}
                  <span className="block text-sm text-muted">{tr("อีก {n} วันจะลบถาวรเอง", { n: trashDaysLeft(c.unused_at!) })}</span>
                </span>
                <PurgeButton kind="clip" id={c.id} title={c.title} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
