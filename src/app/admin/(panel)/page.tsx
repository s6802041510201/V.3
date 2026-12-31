// แดชบอร์ด: ตัวเลขสรุป (กดไปดูรายการได้) · ฉบับร่าง · การแก้ไขล่าสุด
import Link from "next/link";
import HistoryItem from "@/components/admin/HistoryItem";
import DashboardHero from "@/components/admin/DashboardHero";
import Icon, { type IconName } from "@/components/ui/Icon";
import { btnSmall, cardClass } from "@/components/ui/styles";
import { requireProfile } from "@/lib/auth";
import { staffName } from "@/lib/clips-admin";
import { type DashRow, watchable } from "@/lib/dashboard";
import { nowInThailand } from "@/lib/format";
import type { HistoryEvent } from "@/lib/history";
import { fetchHistory } from "@/lib/history-server";
import { getLang, getTr } from "@/lib/i18n/server";
import { tx } from "@/lib/i18n/tr";
import { can } from "@/lib/permissions";
import { publicUrl } from "@/lib/storage";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  const tr = await getTr();
  return { title: tr("แดชบอร์ด | รอบรู้ มจพ.") };
}

function Empty({ icon, children }: { icon: IconName; children: React.ReactNode }) {
  return (
    <div className="px-6 py-10 text-center text-muted">
      <span className="empty-icon">
        <Icon name={icon} size={30} />
      </span>
      <p>{children}</p>
    </div>
  );
}

const DRAFTS = 4;
const EVENTS = 3;

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const [tr, lang, profile, { denied }, supabase] = await Promise.all([getTr(), getLang(), requireProfile(), searchParams, createClient()]);
  const seesHistory = can(profile.role, "audit.view");

  const [{ data, error }, history] = await Promise.all([
    supabase.from("media_with_state").select("*").is("deleted_at", null).order("updated_at", { ascending: false }).returns<DashRow[]>(),
    seesHistory ? fetchHistory(supabase, { limit: 40, tables: ["media", "clips", "playlists", "faqs"] }) : null,
  ]);
  const rows = data ?? [];
  const clipIds = rows.flatMap((r) => (r.clip_id ? [r.clip_id] : []));
  const { data: clips } = clipIds.length ? await supabase.from("clips").select("id").in("id", clipIds).not("published_path", "is", null) : { data: [] };
  const saved = new Set((clips ?? []).map((c) => String(c.id)));

  const live = rows.filter((r) => r.live_state === "live");
  const drafts = rows.filter((r) => r.live_state === "draft");
  const noClip = can(profile.role, "media.publish") ? live.filter((r) => !watchable(r, saved)) : [];
  const stats: { label: string; value: number; href: string; icon: IconName; tone: "green" | "orange" | "blue" | "purple" }[] = [
    { label: tr("เผยแพร่อยู่"), value: live.length, href: "/admin/media?state=live", icon: "published", tone: "green" },
    { label: tr("ฉบับร่าง"), value: drafts.length, href: "/admin/media?state=draft", icon: "draft", tone: "orange" },
    { label: tr("ตั้งเวลาไว้"), value: rows.filter((r) => r.live_state === "scheduled").length, href: "/admin/media?state=scheduled", icon: "clock", tone: "blue" },
    { label: tr("สื่อทั้งหมด"), value: rows.length, href: "/admin/media", icon: "stack", tone: "purple" },
  ];

  // Teacher อ่านประวัติของคนอื่นไม่ได้ จึงแสดงการแก้ไขล่าสุดของแต่ละหัวข้อแทน
  const people = history?.people ?? new Map(await Promise.all([...new Set(rows.slice(0, EVENTS).flatMap((r) => r.updated_by ?? []))].map(async (id) => [id, (await staffName(supabase, id)) ?? ""] as const)));
  const events: HistoryEvent[] =
    history?.events.slice(0, EVENTS) ??
    rows.slice(0, EVENTS).map((r, i) => ({ id: i, at: r.updated_at, actorId: r.updated_by, verb: tx("แก้ไข"), tone: "edit", target: r.title, mediaId: r.id, changes: [] }));

  return (
    <div className="space-y-6">
      <DashboardHero
        title={tr("แดชบอร์ด")}
        lead={tr("ภาพรวมสื่อสำหรับนักศึกษาใหม่ มจพ.")}
        asOf={tr("ข้อมูล ณ วันที่ {date} เวลา {time} น.", nowInThailand(lang))}
      />

      {denied ? (
        <p role="alert" className="rounded-md border border-orange/40 bg-orange/10 px-4 py-3 text-sm text-ink">
          {tr("บทบาทของคุณไม่มีสิทธิ์เข้าหน้านั้น")}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="rounded-lg bg-red/10 px-5 py-4 text-sm text-red-strong">
          {tr("โหลดรายการไม่สำเร็จ กรุณาลองรีเฟรชหน้า")}
        </p>
      ) : null}

      <nav aria-label={tr("สรุปสื่อ")} className="stat-grid">
        {stats.map((s) => (
          <Link key={s.href} href={s.href} className={`stat-card stat-${s.tone}`}>
            <span className="stat-icon">
              <Icon name={s.icon} size={28} />
            </span>
            <span className="stat-text">
              <span className="stat-value font-heading">{s.value}</span>
              <span>{s.label}</span>
            </span>
            <Icon name="chevron" size={22} className="stat-arrow" />
          </Link>
        ))}
      </nav>

      {noClip.map((r) => (
        <div key={r.id} role="note" className="flex flex-wrap items-center gap-3 rounded-lg border-[1.5px] border-red-strong bg-surface px-5 py-3">
          <p className="min-w-0 flex-1 basis-60 text-ink">{tr("“{title}” เผยแพร่อยู่ แต่ยังไม่มีคลิปให้นักศึกษาดู", { title: r.title })}</p>
          <Link href={r.clip_id ? `/admin/media/${r.id}/clip` : `/admin/media/${r.id}#sec-files`} className={btnSmall}>
            {r.clip_id ? tr("แก้ไขคลิป") : tr("ใส่คลิป")}
          </Link>
        </div>
      ))}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section aria-labelledby="draft-title" className={cardClass}>
          <div className="card-head flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <h2 id="draft-title" className="dash-title text-lg">
              <Icon name="draft" size={24} />
              {tr("ฉบับร่าง")}
            </h2>
            {drafts.length > DRAFTS ? (
              <Link href="/admin/media?state=draft" className="dash-more text-sm font-medium">
                {tr("ฉบับร่างทั้งหมด ({n})", { n: drafts.length })}
                <Icon name="arrow" size={18} />
              </Link>
            ) : null}
          </div>
          {drafts.length ? (
            <ul className="divide-y divide-line">
              {drafts.slice(0, DRAFTS).map((r) => (
                <li key={r.id}>
                  <Link href={`/admin/media/${r.id}`} className="group flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-canvas">
                    <span className="flex aspect-video w-28 shrink-0 items-center justify-center overflow-hidden rounded-md bg-[#1f2b5c] font-heading text-2xl text-white">
                      {r.cover_path ? (
                        // eslint-disable-next-line @next/next/no-img-element -- ภาพจาก Storage ภายนอก ไม่ต้องผ่าน next/image
                        <img src={publicUrl(r.cover_path)} alt="" className="size-full object-cover" />
                      ) : (
                        r.episode_no
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-ink group-hover:underline group-hover:underline-offset-4">{r.title}</span>
                      <span className="block text-sm text-muted">{watchable(r, saved) ? tr("มีคลิปแล้ว ยังไม่เผยแพร่") : tr("ยังไม่มีคลิป")}</span>
                    </span>
                    <Icon name="chevron" size={20} className="text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon="draft">{rows.length ? tr("ไม่มีฉบับร่างค้างอยู่") : tr("ยังไม่มีสื่อ ไปที่เมนู “เพิ่มสื่อ” เพื่อเริ่มต้น")}</Empty>
          )}
        </section>

        <section aria-labelledby="recent-title" className={cardClass}>
          <div className="card-head flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <h2 id="recent-title" className="dash-title text-lg">
              <Icon name="history" size={24} />
              {tr("การแก้ไขล่าสุด")}
            </h2>
            {seesHistory ? (
              <Link href="/admin/audit" className="dash-more text-sm font-medium">
                {tr("ประวัติการแก้ไขทั้งหมด")}
                <Icon name="arrow" size={18} />
              </Link>
            ) : null}
          </div>
          {events.length ? (
            <ul className="divide-y divide-line">
              {events.map((e) => (
                <HistoryItem key={e.id} event={e} name={(e.actorId && people.get(e.actorId)) || null} tr={tr} lang={lang} />
              ))}
            </ul>
          ) : (
            <Empty icon="history">{tr("ยังไม่มีประวัติ")}</Empty>
          )}
        </section>
      </div>
    </div>
  );
}
