// ห้องดูวิดีโอของแต่ละด่าน (UC02, UC04): วิดีโอ + บท + แหล่งข้อมูล + ช่องทางติดต่อ
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import QuestView from "@/components/student/QuestView";
import { getDict } from "@/lib/i18n/server";
import { getQuestPage } from "@/lib/public-data";
import { shareMeta } from "@/lib/share-meta";
import { publicUrl } from "@/lib/storage";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = await getQuestPage(slug).catch(() => null);
  const { lang, t } = await getDict();
  if (!page) return { title: t.site.name };
  const q = page.quest;
  return shareMeta({
    title: t.meta.questTitle(q.episode_no, q.title),
    description: q.description ?? t.meta.description,
    siteName: t.site.name,
    lang,
    path: `/topic/${slug}`,
    cover: q.cover_path ? publicUrl(q.cover_path) : null,
  });
}

export default async function QuestPage({ params }: Props) {
  const { slug } = await params;
  const page = await getQuestPage(slug);
  if (!page) notFound();
  return <QuestView quest={page.quest} prev={page.prev} next={page.next} liveIds={page.liveIds} />;
}
