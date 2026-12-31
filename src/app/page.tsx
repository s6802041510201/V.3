// หน้าแรก (UC01): แนะนำเว็บ + ช่องค้นหา + หัวข้อแนะนำ (ตามลำดับ playlist หน้าแรก)
import "@/components/student/topic-browser.css";
import Link from "next/link";

import QuestGrid from "@/components/student/QuestGrid";
import ShareButton from "@/components/student/ShareButton";
import StudentShell from "@/components/student/StudentShell";
import { HeroArt } from "@/components/ui/Decor";
import Icon from "@/components/ui/Icon";
import { btnAccent } from "@/components/ui/styles";
import { getDict } from "@/lib/i18n/server";
import { getAllSummaries, getHomeSummaries } from "@/lib/public-data";
import { publicSiteUrl } from "@/lib/site-url";

// หน้านี้อยู่ที่ src/app/page.tsx (นอกกลุ่ม (student)) จึงต้องห่อด้วย StudentShell และกำหนด dynamic เอง
export const dynamic = "force-dynamic";

/** หน้าแรกโชว์เฉพาะหัวข้อแรก ๆ ของ Playlist หน้าแรก ที่เหลือดูในหน้าหัวข้อทั้งหมด */
const FEATURED_MAX = 3;

export default async function HomePage() {
  const { t } = await getDict();
  // ไม่ throw เมื่อโหลดไม่ได้ เพราะหน้านี้อยู่นอก error boundary ของกลุ่ม (student) แสดงข้อความในหน้าแทน
  const [quests, all] = await Promise.all([getHomeSummaries().catch(() => null), getAllSummaries().catch(() => null)]);

  return (
    <StudentShell>
      {quests === null ? (
        <div className="mx-auto max-w-xl px-4 py-24 text-center">
          <h1 className="text-2xl">{t.home.loadFailed}</h1>
          <p className="mt-3 text-muted">{t.home.loadFailedHint}</p>
          <Link href="/" prefetch={false} className={`${btnAccent} mt-6`}>
            {t.home.retry}
          </Link>
        </div>
      ) : (
        <HomeContent quests={quests} all={all ?? quests} t={t} />
      )}
    </StudentShell>
  );
}

function HomeContent({
  quests,
  all,
  t,
}: {
  quests: Awaited<ReturnType<typeof getHomeSummaries>>;
  /** ทุกหัวข้อที่เผยแพร่ ใช้นับจำนวนและเวลารวม */
  all: Awaited<ReturnType<typeof getAllSummaries>>;
  t: Awaited<ReturnType<typeof getDict>>["t"];
}) {
  const totalSec = all.reduce((n, q) => n + (q.duration_sec ?? 0), 0);
  const facts: { label: string; value: string }[] = [
    { label: t.home.factLevels, value: t.home.factLevelsValue(all.length) },
    ...(totalSec > 0
      ? [{ label: t.home.factTime, value: t.home.factTimeValue(Math.max(1, Math.round(totalSec / 60))) }]
      : []),
    { label: t.home.factAccess, value: t.home.factAccessValue },
  ];
  return (
    <>
      <section className="on-dark relative isolate overflow-hidden bg-band text-white" aria-labelledby="hero-title">
        <HeroArt />
        <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.15fr_1fr] md:items-center md:py-16">
          <div>
            <p className="inline-flex items-center gap-3 text-sm font-medium text-white/85">
              <span aria-hidden="true" className="h-0.5 w-8 bg-orange" />
              {t.site.tagline}
            </p>
            <h1 id="hero-title" className="mt-4 text-4xl md:text-5xl">
              {t.home.heroWords.map((w, i) => (
                <span key={w}>
                  {i > 0 ? " " : ""}
                  <span className="whitespace-nowrap">{w}</span>
                </span>
              ))}
            </h1>
            <p className="mt-5 max-w-xl text-lg text-white/90">{t.home.heroDesc}</p>
            <dl className="mt-8 flex flex-wrap gap-x-8 gap-y-4 border-t border-white/20 pt-6">
              {facts.map((f) => (
                <div key={f.label}>
                  <dt className="text-xs text-white/75">{f.label}</dt>
                  <dd className="mt-0.5 font-medium text-white">{f.value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-6">
              <ShareButton path="/" title={t.share.home} base={publicSiteUrl()} fileName="kmutnb-guide" onDark />
            </div>
          </div>
          <form action="/search" method="get" role="search" className="home-search rounded-lg bg-surface p-6 text-ink shadow-md">
            <label htmlFor="home-search" className="block font-semibold text-navy">{t.search.label}</label>
            <div className="topics-search">
              <Icon name="search" size={24} className="topics-search-icon" />
              <input id="home-search" name="q" type="search" placeholder={t.search.placeholder} maxLength={100} autoComplete="off" />
              <button type="submit">{t.questsPage.searchButton}</button>
            </div>
          </form>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <h2 className="section-title text-2xl">{t.home.featured}</h2>
          <Link href="/topics" className="home-more">
            {t.questsPage.showAll}
            <Icon name="arrow" size={18} />
          </Link>
        </div>
        <QuestGrid quests={quests.slice(0, FEATURED_MAX)} />
      </div>
    </>
  );
}
