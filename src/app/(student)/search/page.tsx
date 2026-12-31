// ค้นหา / FAQ (UC03): ค้นด่านและคำถามที่พบบ่อย พร้อมช่องทางติดต่อหน่วยงาน
import type { Metadata } from "next";
import HelpBox from "@/components/student/HelpBox";
import OfficeContacts from "@/components/student/OfficeContacts";
import SearchPanel from "@/components/student/SearchPanel";
import { faqTopicId } from "@/lib/faq-topics";
import { topicCategory, topicCategoryLabel } from "@/lib/topic-categories";
import { getDict } from "@/lib/i18n/server";
import { getFaqs, getLiveQuests } from "@/lib/public-data";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDict()).t.meta.search };
}

type Props = { searchParams: Promise<{ q?: string | string[] }> };

export default async function SearchPage({ searchParams }: Props) {
  const sp = await searchParams;
  const initialQuery = (Array.isArray(sp.q) ? sp.q[0] : sp.q)?.slice(0, 100) ?? "";

  const [quests, faqs, { lang }] = await Promise.all([getLiveQuests(), getFaqs(), getDict()]);
  const byId = new Map(quests.map((q) => [q.id, q]));

  return (
    <SearchPanel
        initialQuery={initialQuery}
        quests={quests.map((q) => ({
          id: q.id,
          slug: q.slug,
          episode_no: q.episode_no,
          title: q.title,
          description: q.description,
          category: topicCategoryLabel(topicCategory(q.title, q.category), lang),
          keywords: [q.category, ...q.chapters.map((c) => c.title)],
        }))}
        faqs={faqs.map((f) => {
          const q = f.media_id ? byId.get(f.media_id) : undefined;
          return {
            id: f.id,
            question: f.question,
            answer: f.answer,
            category: faqTopicId(f.category),
            episode_no: q?.episode_no ?? null,
            quest_slug: q?.slug ?? null,
          };
        })}
      >
      <OfficeContacts />
      <HelpBox />
    </SearchPanel>
  );
}
