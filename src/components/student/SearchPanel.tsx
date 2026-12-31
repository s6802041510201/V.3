"use client";

// หน้าค้นหา / FAQ (UC03): แถบหัว + ช่องค้นหา + คำถามแยกตามหัวข้อ · ค้นในเบราว์เซอร์ เพราะข้อมูลมีไม่มาก
import "./topic-browser.css";
import "./faq-page.css";
import Link from "next/link";
import { type ReactNode, useMemo, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import { faqTopicIcon, faqTopicIds, faqTopicLabel, type FaqTopicId } from "@/lib/faq-topics";
import { matchesAll, searchTerms } from "@/lib/search";
import { useI18n } from "@/lib/i18n/client";

export type SearchQuest = {
  id: string;
  slug: string;
  episode_no: number;
  title: string;
  description: string | null;
  category: string;
  keywords: string[]; // หมวด + ชื่อบท ไว้ให้ค้นเจอ
};

export type SearchFaq = {
  id: string;
  question: string;
  answer: string;
  category: FaqTopicId;
  episode_no: number | null;
  quest_slug: string | null;
};

/** ลิงก์ที่พิมพ์ไว้ในคำตอบให้กดเปิดได้ (รับเฉพาะ http/https) */
const withLinks = (text: string) =>
  text.split(/(https?:\/\/[^\s<>"“”]*[^\s<>"“”.,;:!?)\]])/g).map((part, i) =>
    i % 2 ? (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="font-medium text-navy underline underline-offset-2 hover:text-orange-strong">
        {part}
      </a>
    ) : (
      part
    ),
  );

export default function SearchPanel({
  quests,
  faqs,
  initialQuery,
  children,
}: {
  quests: SearchQuest[];
  faqs: SearchFaq[];
  initialQuery: string;
  children?: ReactNode;
}) {
  const { t, lang } = useI18n();
  const results = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState(initialQuery);
  const terms = useMemo(() => searchTerms(query), [query]);
  const searching = terms.length > 0;

  const questHits = useMemo(
    () =>
      searching
        ? quests.filter((q) => matchesAll([q.title, q.description, q.category, ...q.keywords], terms))
        : [],
    [quests, terms, searching],
  );
  const faqHits = useMemo(
    () => (searching ? faqs.filter((f) => matchesAll([f.question, f.answer, faqTopicLabel(f.category, "th"), faqTopicLabel(f.category, "en")], terms)) : faqs),
    [faqs, terms, searching],
  );

  const groups = faqTopicIds.flatMap((id) => {
    const items = faqHits.filter((f) => f.category === id);
    return items.length ? [{ id, items }] : [];
  });

  function onChange(v: string) {
    setQuery(v);
    try {
      window.history.replaceState(null, "", v.trim() ? `?q=${encodeURIComponent(v.trim())}` : window.location.pathname);
    } catch {
      /* ไม่เป็นไร แค่ไม่อัปเดตลิงก์ */
    }
  }

  return (
    <div className="faq-page">
      <div className="topics-hero">
        <span className="faq-hero-icon">
          <Icon name="faq" size={34} />
        </span>
        <h1 className="text-3xl md:text-4xl">{t.searchPage.title}</h1>
        <p className="faq-hero-text">{t.searchPage.desc}</p>
        <form
          role="search"
          className="topics-search"
          onSubmit={(e) => {
            e.preventDefault();
            // มือถือ: ปิดแป้นพิมพ์แล้วเลื่อนไปดูผล
            (document.activeElement as HTMLElement | null)?.blur();
            results.current?.scrollIntoView({ block: "start" });
          }}
        >
          <Icon name="search" size={24} className="topics-search-icon" />
          <input id="q" type="search" value={query} onChange={(e) => onChange(e.target.value)} aria-label={t.search.label} placeholder={t.search.placeholder} maxLength={100} autoComplete="off" />
          <button type="submit">{t.questsPage.searchButton}</button>
        </form>
      </div>

      <div ref={results} className="mx-auto max-w-4xl scroll-mt-24 px-4 py-8 sm:px-6">
      <p className="sr-only" role="status" aria-live="polite">
        {searching ? t.search.status(questHits.length, faqHits.length) : ""}
      </p>

      {searching && (questHits.length > 0 || faqHits.length === 0) ? (
        <section aria-labelledby="res-quests" className="mb-10">
          <h2 id="res-quests" className="section-title text-xl">
            {t.search.relatedLevels(questHits.length)}
          </h2>
          {questHits.length === 0 ? (
            <p className="mt-3 text-muted">{t.search.noLevel(query.trim())}</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {questHits.map((q) => (
                <li key={q.id}>
                  <Link
                    href={`/topic/${q.slug}`}
                    className="block rounded-lg border border-line bg-surface p-5 transition hover:border-navy hover:shadow-md"
                  >
                    <span className="text-sm font-semibold text-peri-strong">
                      {t.grid.level(q.episode_no)}
                      {q.category ? ` · ${q.category}` : ""}
                    </span>
                    <span className="mt-1 block font-medium text-navy">{q.title}</span>
                    {q.description ? (
                      <span className="mt-1 line-clamp-2 block text-sm text-muted">{q.description}</span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {!searching && groups.length > 1 ? (
        <nav aria-label={t.search.topics} className="faq-nav">
          {groups.map(({ id }) => (
            <a key={id || "general"} href={`#faq-${id || "general"}`}>
              <Icon name={faqTopicIcon(id)} size={19} />
              {faqTopicLabel(id, lang)}
            </a>
          ))}
        </nav>
      ) : null}

      <section aria-labelledby="res-faq">
        <h2 id="res-faq" className={searching ? "section-title text-xl" : "sr-only"}>
          {t.search.faq(searching ? faqHits.length : null)}
        </h2>
        {faqHits.length === 0 ? <p className="mt-3 text-muted">{searching ? t.search.noFaq(query.trim()) : t.search.emptyFaq}</p> : null}
        {groups.map(({ id, items }) => (
          <section key={id || "general"} id={`faq-${id || "general"}`} aria-labelledby={`faq-title-${id || "general"}`} className="faq-group">
            <h3 id={`faq-title-${id || "general"}`} className="faq-group-title">
              <Icon name={faqTopicIcon(id)} size={26} />
              {faqTopicLabel(id, lang)}
            </h3>
            <ul className="faq-list">
              {items.map((f) => (
                <li key={f.id}>
                  <details open={searching && faqHits.length <= 3}>
                    <summary>
                      <span>{f.question}</span>
                      <Icon name="chevron" size={18} />
                    </summary>
                    <div className="faq-answer">
                      <p>{withLinks(f.answer)}</p>
                      {f.quest_slug && f.episode_no ? (
                        <Link
                          href={`/topic/${f.quest_slug}`}
                          className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-navy underline underline-offset-4 hover:text-orange-strong"
                        >
                          {t.search.inLevel(f.episode_no)}
                        </Link>
                      ) : null}
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </section>
      {children}
      </div>
    </div>
  );
}
