// ประวัติการแก้ไข (F10): ใครแก้อะไร เมื่อไร เปลี่ยนจากอะไรเป็นอะไร (Admin เท่านั้น)
// ตัวกรองอยู่ใน URL: ?who=<รหัสคน> &topic=<รหัสหัวข้อ> &before=<รหัสรายการ> (ดูย้อนหลังต่อ)
import Link from "next/link";
import HistoryItem from "@/components/admin/HistoryItem";
import AdminPageHeader from "@/components/admin/PageHeader";
import { btnPrimary, btnSecondary, cardClass, inputClass, labelClass } from "@/components/ui/styles";
import { requirePermission } from "@/lib/auth";
import { type HistoryEvent, when } from "@/lib/history";
import { fetchHistory } from "@/lib/history-server";
import { getLang, getTr } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  const tr = await getTr();
  return { title: tr("ประวัติการแก้ไข | รอบรู้ มจพ.") };
}

const PER_PAGE = 60;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function HistoryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [tr, lang, sp] = await Promise.all([getTr(), getLang(), searchParams]);
  await requirePermission("audit.view");
  const uuid = (v: string | string[] | undefined) => (typeof v === "string" && UUID_RE.test(v) ? v : "");
  const who = uuid(sp.who);
  const topic = uuid(sp.topic);
  const before = typeof sp.before === "string" && /^\d{1,15}$/.test(sp.before) ? Number(sp.before) : undefined;

  const { events, people, topics, next, error } = await fetchHistory(await createClient(), { limit: PER_PAGE, before, actor: who, topic });
  const days = new Map<string, HistoryEvent[]>();
  for (const e of events) {
    const w = when(e.at, lang);
    const label = w.kind === "today" ? tr("วันนี้") : w.kind === "yesterday" ? tr("เมื่อวาน") : w.day;
    days.set(label, [...(days.get(label) ?? []), e]);
  }
  const older = new URLSearchParams({ ...(who ? { who } : {}), ...(topic ? { topic } : {}), before: String(next) });

  return (
    <div className="space-y-6">
      <AdminPageHeader icon="history" title={tr("ประวัติการแก้ไข")} description={tr("ดูว่าใครแก้อะไร เมื่อไร และเปลี่ยนจากอะไรเป็นอะไร")} />

      <form method="get" className={`${cardClass} flex flex-wrap items-end gap-4 p-5`}>
        <div className="min-w-0 flex-1 basis-48">
          <label htmlFor="who" className={labelClass}>
            {tr("คนที่แก้")}
          </label>
          <select id="who" name="who" defaultValue={who} className={inputClass}>
            <option value="">{tr("ทุกคน")}</option>
            {[...people].map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-0 flex-1 basis-60">
          <label htmlFor="topic" className={labelClass}>
            {tr("หัวข้อ")}
          </label>
          <select id="topic" name="topic" defaultValue={topic} className={inputClass}>
            <option value="">{tr("ทุกหัวข้อ")}</option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.episode_no}. {t.title}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className={btnPrimary}>
          {tr("แสดง")}
        </button>
        {who || topic || before ? (
          <Link href="/admin/audit" className={btnSecondary}>
            {tr("ล้าง")}
          </Link>
        ) : null}
      </form>

      {error ? (
        <p role="alert" className="rounded-lg bg-red/10 px-5 py-4 text-sm text-red-strong">
          {tr("โหลดรายการไม่สำเร็จ กรุณาลองรีเฟรชหน้า")}
        </p>
      ) : null}
      {!error && !events.length ? <p className={`${cardClass} px-6 py-12 text-center text-muted`}>{next ? tr("ช่วงนี้ไม่มีรายการที่แสดงได้ กดดูเก่ากว่านี้") : tr("ยังไม่มีประวัติ")}</p> : null}

      {[...days].map(([label, list]) => (
        <section key={label} aria-label={label} className={cardClass}>
          <h2 className="border-b border-line px-5 py-3 text-base font-semibold text-navy">{label}</h2>
          <ul className="divide-y divide-line">
            {list.map((e) => (
              <HistoryItem key={e.id} event={e} name={e.actorId ? (people.get(e.actorId) ?? null) : null} tr={tr} lang={lang} detail />
            ))}
          </ul>
        </section>
      ))}

      {next ? (
        <Link href={`/admin/audit?${older}`} className={btnSecondary}>
          {tr("ดูเก่ากว่านี้")}
        </Link>
      ) : null}
    </div>
  );
}
