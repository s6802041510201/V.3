// เนื้อหาหน้าห้องดูวิดีโอของแต่ละด่าน ใช้ร่วมกันระหว่างหน้านักศึกษา (/topic/[slug]) และหน้าดูตัวอย่างของผู้ดูแล
// โหมด preview: ไม่มีลิงก์ย้อนกลับ/ด่านก่อนหน้า-ถัดไป
import Link from "next/link";
import ShareButton from "@/components/student/ShareButton";
import TopicPlayer from "@/components/student/TopicPlayer";
import { cardClass } from "@/components/ui/styles";
import { formatDateOnly, formatDuration } from "@/lib/format";
import { getDict } from "@/lib/i18n/server";
import { publicSiteUrl } from "@/lib/site-url";
import { publicUrl } from "@/lib/storage";
import { topicCategory, topicCategoryLabel } from "@/lib/topic-categories";
import type { QuestDetail, QuestSummary } from "@/lib/quest-types";

function Block({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className={`${cardClass} min-w-0 p-6 md:p-7`}>
      <div className="card-head -mx-6 -mt-6 px-6 py-4 md:-mx-7 md:-mt-7 md:px-7">
        <h2 id={id} className="section-title text-xl">
          {title}
        </h2>
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

export default async function QuestView({
  quest: q,
  prev,
  next,
  preview = false,
}: {
  quest: QuestDetail;
  prev: QuestSummary | null;
  next: QuestSummary | null;
  liveIds: string[];
  preview?: boolean;
}) {
  const { lang, t } = await getDict();
  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 md:py-6">
      {preview ? null : (
        <Link href="/" className="inline-flex min-h-11 items-center text-sm font-medium text-navy underline underline-offset-4 hover:text-orange-strong">
          {t.quest.back}
        </Link>
      )}

      <header className="mb-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-brand px-3 py-1 text-sm font-semibold text-white">{t.grid.level(q.episode_no)}</span>
          <span className="rounded-md bg-tint px-3 py-1 text-sm font-medium text-navy">{topicCategoryLabel(topicCategory(q.title, q.category), lang)}</span>
          {q.duration_sec ? (
            <span className="text-sm text-muted">{t.grid.minutes(formatDuration(q.duration_sec))}</span>
          ) : null}
        </div>
        <h1 className="mt-3 text-2xl md:text-3xl">{q.title}</h1>
      </header>

      <TopicPlayer
        key={q.clip_version ?? q.id}
        title={q.title}
        clipSrc={q.clip_version ? (preview ? `/api/admin/media/${q.id}/clip` : `/topic/${q.slug}/clip?v=${q.clip_version}`) : null}
        video169={q.video_169_path}
        video916={q.video_916_path}
        subtitle={q.subtitle_path}
        cover={q.cover_path ? publicUrl(q.cover_path) : null}
        chapters={q.chapters}
        duration={q.duration_sec}
        next={next && !preview ? { href: `/topic/${next.slug}`, label: t.quest.next } : null}
      />

      <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl min-w-0 flex-[1_1_20rem]">
          {q.description ? <p>{q.description}</p> : null}
          <p className="mt-1 text-sm text-muted">{t.player.dataNote}</p>
        </div>
        {preview ? null : (
          <ShareButton
            path={`/topic/${q.slug}`}
            title={t.quest.levelTitle(q.episode_no, q.title)}
            base={publicSiteUrl()}
            fileName={`kmutnb-guide-${q.slug}`}
          />
        )}
      </div>

      <div className="mt-10 grid items-start gap-6 lg:grid-cols-2">
        {q.sources.length > 0 ? (
          <Block id="sources-title" title={t.quest.sources}>
            <ul className="space-y-2">
              {q.sources.map((s) => (
                <li key={s.url}>
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-navy underline underline-offset-4 hover:text-orange-strong"
                  >
                    {s.label}
                  </a>
                  {s.checked_at ? (
                    <span className="block text-sm text-muted">{t.quest.checkedAt(formatDateOnly(s.checked_at, lang))}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          </Block>
        ) : null}

        {q.contacts.length > 0 ? (
          <Block id="contacts-title" title={t.quest.contacts}>
            <ul className="space-y-2">
              {q.contacts.map((c) => (
                <li key={`${c.label}|${c.value}`} className="text-sm">
                  <span className="text-muted">{c.label}: </span>
                  {c.url ? (
                    <a
                      href={c.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-navy underline underline-offset-4 hover:text-orange-strong"
                    >
                      {c.value}
                    </a>
                  ) : (
                    <span className="font-medium text-ink">{c.value}</span>
                  )}
                </li>
              ))}
            </ul>
          </Block>
        ) : null}
      </div>

      {preview ? null : (
        <nav aria-label={t.quest.navLabel} className="mt-10 grid gap-4 sm:grid-cols-2">
          {prev ? (
            <Link href={`/topic/${prev.slug}`} className={`${cardClass} block p-5 transition hover:border-navy hover:shadow-md`}>
              <span className="text-sm text-muted">{t.quest.prev}</span>
              <span className="mt-1 block font-medium text-navy">
                {t.quest.levelTitle(prev.episode_no, prev.title)}
              </span>
            </Link>
          ) : (
            <span />
          )}
          {next ? (
            <Link href={`/topic/${next.slug}`} className={`${cardClass} block p-5 text-right transition hover:border-navy hover:shadow-md`}>
              <span className="text-sm text-muted">{t.quest.next}</span>
              <span className="mt-1 block font-medium text-navy">
                {t.quest.levelTitle(next.episode_no, next.title)}
              </span>
            </Link>
          ) : null}
        </nav>
      )}
    </div>
  );
}
