import Link from "next/link";
import AdminPageHeader from "@/components/admin/PageHeader";
import { badgeClass, btnPrimary, btnSecondary, cardClass } from "@/components/ui/styles";
import { requireProfile } from "@/lib/auth";
import { formatDateTime, LIVE_STATE_CLASS, LIVE_STATE_LABEL, type LiveState } from "@/lib/format";
import { can, ROLE_LABEL } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

import { getLang, getTr } from "@/lib/i18n/server";
export async function generateMetadata() {
  const tr = await getTr();
  return { title: tr("แดชบอร์ด | FRESHY QUEST") };
}

type Row = { id: string; episode_no: number; title: string; live_state: LiveState; updated_at: string };

// แดชบอร์ด: ตัวเลขสรุปตามสถานะ · งานที่ควรทำต่อ · สื่อที่แก้ไขล่าสุด · สิทธิ์ของบัญชี
export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const tr = await getTr();
  const lang = await getLang();
  const profile = await requireProfile();
  const { denied } = await searchParams;

  const supabase = await createClient();
  const { data } = await supabase
    .from("media_with_state")
    .select("id, episode_no, title, live_state, updated_at")
    .is("deleted_at", null)
    .returns<Row[]>();

  const rows = data ?? [];
  const count = (s: LiveState) => rows.filter((r) => r.live_state === s).length;
  const recent = [...rows].sort((a, b) => (b.updated_at ?? "").localeCompare(a.updated_at ?? "")).slice(0, 5);
  const drafts = count("draft");
  const canPublish = can(profile.role, "media.publish");

  const stats: { label: string; hint: string; value: number; top: string; dot: string; num: string }[] = [
    { label: tr("สื่อทั้งหมด"), hint: tr("ทุกสถานะรวมกัน (ไม่นับถังขยะ)"), value: rows.length, top: "border-t-navy", dot: "bg-navy", num: "text-navy" },
    { label: tr("เผยแพร่อยู่"), hint: tr("นักศึกษาเห็นแล้ว"), value: count("live"), top: "border-t-teal-strong", dot: "bg-teal-strong", num: "text-teal-strong" },
    { label: tr("ตั้งเวลาไว้"), hint: tr("รอถึงเวลาแล้วเผยแพร่เอง"), value: count("scheduled"), top: "border-t-peri-strong", dot: "bg-peri-strong", num: "text-peri-strong" },
    { label: tr("ฉบับร่าง"), hint: tr("ยังไม่เผยแพร่ นักศึกษายังไม่เห็น"), value: drafts, top: "border-t-amber", dot: "bg-amber", num: "text-amber-strong" },
  ];

  return (
    <div>
      <AdminPageHeader
        title={tr("แดชบอร์ด")}
        description={tr("สวัสดี {name} · สรุปภาพรวมสื่อและงานที่ควรทำต่อ", { name: profile.name })}
        actions={
          can(profile.role, "media.create") ? (
            <Link href="/admin/media/new" className={btnPrimary}>
              {tr("+ เพิ่มสื่อใหม่")}
            </Link>
          ) : null
        }
      />

      {denied ? (
        <p role="alert" className="mb-6 rounded-md border border-orange/40 bg-orange/10 px-4 py-3 text-sm text-ink">
          {tr("บทบาทของคุณไม่มีสิทธิ์เข้าหน้านั้น")}
        </p>
      ) : null}

      <section aria-label={tr("สรุปสื่อ")} className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className={`rounded-lg border-[1.5px] border-t-[6px] border-edge bg-surface p-5 shadow-sm ${s.top}`}>
            <p className="flex items-center gap-2 text-base font-semibold text-ink">
              <span aria-hidden="true" className={`size-3 shrink-0 rounded-full ${s.dot}`} />
              {s.label}
            </p>
            <p className={`mt-2 font-heading text-4xl leading-none ${s.num}`}>{s.value}</p>
            <p className="mt-2 text-xs text-muted">{s.hint}</p>
          </div>
        ))}
      </section>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1.6fr_1fr]">
        <section aria-labelledby="recent-title" className={cardClass}>
          <div className="card-head flex flex-wrap items-center justify-between gap-3 px-6 py-4">
            <h2 id="recent-title" className="text-lg">
              {tr("สื่อที่แก้ไขล่าสุด")}
            </h2>
            <Link href="/admin/media" className="text-sm font-medium text-navy underline underline-offset-4 hover:text-orange-strong">
              {tr("ดูทั้งหมด")}
            </Link>
          </div>
          {recent.length === 0 ? (
            <p className="px-6 py-10 text-center text-muted">{tr("ยังไม่มีสื่อ กด “+ เพิ่มสื่อใหม่” เพื่อเริ่มต้น")}</p>
          ) : (
            <ul>
              {recent.map((m) => (
                <li key={m.id} className="border-b border-line last:border-0">
                  <Link
                    href={`/admin/media/${m.id}`}
                    className="flex flex-wrap items-center gap-x-4 gap-y-1 px-6 py-4 transition-colors hover:bg-canvas"
                  >
                    <span className="w-8 font-heading text-lg text-navy">{m.episode_no}</span>
                    <span className="min-w-0 flex-1 font-medium text-ink">{m.title}</span>
                    <span className={`${badgeClass} ${LIVE_STATE_CLASS[m.live_state]}`}>{tr(LIVE_STATE_LABEL[m.live_state])}</span>
                    <span className="w-full text-sm text-muted sm:w-auto">{formatDateTime(m.updated_at, lang)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-8">
          <section aria-labelledby="todo-title" className={`${cardClass} p-6`}>
            <div className="card-head -mx-6 -mt-6 px-6 py-4">
              <h2 id="todo-title" className="text-lg">
                {tr("งานที่ควรทำต่อ")}
              </h2>
            </div>
            {drafts > 0 ? (
              <>
                <p className="mt-3 text-muted">
                  {canPublish
                    ? tr("มีฉบับร่าง {drafts} รายการ รอตรวจและเผยแพร่", { drafts })
                    : tr("มีฉบับร่าง {drafts} รายการ แก้ไขต่อได้ เมื่อพร้อมให้แจ้ง Admin เป็นผู้เผยแพร่", { drafts })}
                </p>
                <Link href="/admin/media?state=draft" className={`${btnSecondary} mt-4`}>
                  {tr("ดูฉบับร่าง")}
                </Link>
              </>
            ) : (
              <p className="mt-3 text-muted">{tr("ไม่มีฉบับร่างค้างอยู่ ตอนนี้ไม่มีงานที่ต้องทำต่อ")}</p>
            )}
          </section>

          <section aria-labelledby="perm-title" className={`${cardClass} p-6`}>
            <div className="card-head -mx-6 -mt-6 px-6 py-4">
              <h2 id="perm-title" className="text-lg">
                {tr("สิทธิ์ของบัญชีนี้")}
              </h2>
            </div>
            <p className="mt-4 text-sm text-muted">{tr(ROLE_LABEL[profile.role])}</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              {(
                [
                  [tr("เพิ่ม/แก้ไขสื่อ"), "media.create"],
                  [tr("เผยแพร่/ตั้งเวลา"), "media.publish"],
                  [tr("ลบและกู้คืนสื่อ"), "media.delete"],
                  [tr("จัดการ Playlist"), "playlists.manage"],
                  [tr("จัดการผู้ใช้"), "users.manage"],
                  [tr("ดูสถิติ"), "stats.view"],
                ] as const
              ).map(([label, perm]) => {
                const allowed = can(profile.role, perm);
                return (
                  <li key={perm} className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className={`inline-flex size-5 shrink-0 items-center justify-center rounded text-xs font-bold ${
                        allowed ? "bg-teal-deep text-white" : "bg-line text-muted"
                      }`}
                    >
                      {allowed ? "✓" : "–"}
                    </span>
                    <span className={allowed ? "text-ink" : "text-muted"}>
                      {label} <span className="sr-only">{allowed ? tr("ทำได้") : tr("ทำไม่ได้")}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
