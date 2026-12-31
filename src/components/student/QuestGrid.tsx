"use client";

// การ์ดหัวข้อแนะนำในหน้าแรก (ตัวกรองหมวดหมู่อยู่ในหน้าหัวข้อทั้งหมด)
import Link from "next/link";
import Cover from "@/components/student/Cover";
import { useI18n } from "@/lib/i18n/client";
import { formatDuration } from "@/lib/format";
import type { QuestSummary } from "@/lib/quest-types";
import { topicCategory, topicCategoryLabel } from "@/lib/topic-categories";

function QuestCard({ q }: { q: QuestSummary }) {
  const { t, lang } = useI18n();
  return (
    <li>
      <Link
        href={`/topic/${q.slug}`}
        className="group flex h-full flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-sm transition hover:border-navy hover:shadow-md"
      >
        <Cover episodeNo={q.episode_no} coverPath={q.cover_path} />
        <div className="flex flex-1 flex-col p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-navy">{t.grid.level(q.episode_no)}</span>
          </div>
          <h3 className="mt-2 text-lg group-hover:underline group-hover:underline-offset-4">{q.title}</h3>
          <p className="mt-auto pt-4 text-sm text-muted">
            {[topicCategoryLabel(topicCategory(q.title, q.category), lang), q.duration_sec ? t.grid.minutes(formatDuration(q.duration_sec)) : null]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </Link>
    </li>
  );
}

export default function QuestGrid({ quests }: { quests: QuestSummary[] }) {
  const { t } = useI18n();
  if (quests.length === 0) {
    return <p className="rounded-lg border border-line bg-surface p-8 text-center text-muted">{t.grid.empty}</p>;
  }
  return (
    <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {quests.map((q) => (
        <QuestCard key={q.id} q={q} />
      ))}
    </ul>
  );
}
