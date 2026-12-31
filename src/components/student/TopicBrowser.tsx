"use client";

// หน้า "หัวข้อทั้งหมด": ช่องค้นหาด้านบน · ตัวกรองหมวดหมู่ด้านซ้าย · การ์ดหัวข้อด้านขวา
// กรองในเบราว์เซอร์ทันทีที่พิมพ์ และเก็บคำค้น/หมวดไว้ในลิงก์ (?q= &cat=) กดย้อนกลับหรือแชร์แล้วได้ผลเดิม
import "./topic-browser.css";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import Cover from "@/components/student/Cover";
import Icon from "@/components/ui/Icon";
import { btnSecondary } from "@/components/ui/styles";
import { formatDuration } from "@/lib/format";
import { useI18n } from "@/lib/i18n/client";
import type { QuestSummary } from "@/lib/quest-types";
import { matchesAll, searchTerms } from "@/lib/search";
import { type TopicCategory, topicCategory, topicCategoryLabel, topicCategoryOrder } from "@/lib/topic-categories";

type Filter = TopicCategory | "";

export default function TopicBrowser({ quests }: { quests: QuestSummary[] }) {
  const { t, lang } = useI18n();
  const p = t.questsPage;
  const url = useSearchParams(); // อ่านจากลิงก์จริง กดย้อนกลับมาจากหน้าคลิปแล้วคำค้นยังอยู่
  const items = useMemo(() => quests.map((q) => ({ ...q, cat: topicCategory(q.title, q.category) })), [quests]);
  // แสดงครบทุกหมวดเสมอ แม้ยังไม่มีหัวข้อ (หมวด "อื่น ๆ" ขึ้นเฉพาะเมื่อมีหัวข้อที่ไม่เข้าหมวดไหน)
  const categories = topicCategoryOrder.filter((id) => id !== "other" || items.some((q) => q.cat === id));
  const [query, setQuery] = useState((url.get("q") ?? "").slice(0, 100));
  const [category, setCategory] = useState<Filter>(categories.find((c) => c === url.get("cat")) ?? "");
  const results = useRef<HTMLElement>(null);

  const terms = searchTerms(query);
  const found = terms.length ? items.filter((q) => matchesAll([String(q.episode_no), q.title, q.description, q.category, topicCategoryLabel(q.cat, "th"), topicCategoryLabel(q.cat, "en")], terms)) : items;
  const shown = category ? found.filter((q) => q.cat === category) : found;
  const count = (c: Filter) => (c ? found.filter((q) => q.cat === c).length : found.length);

  useEffect(() => {
    const params = new URLSearchParams({ ...(query.trim() ? { q: query.trim() } : {}), ...(category ? { cat: category } : {}) }).toString();
    try {
      window.history.replaceState(null, "", params ? `?${params}` : window.location.pathname);
    } catch {
      /* ไม่เป็นไร แค่ไม่อัปเดตลิงก์ */
    }
  }, [query, category]);

  return (
    <>
      <div className="topics-hero">
        <h1 className="text-3xl md:text-4xl">{p.title}</h1>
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
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={p.searchLabel} placeholder={p.placeholder} maxLength={100} autoComplete="off" />
          <button type="submit">{p.searchButton}</button>
        </form>
      </div>

      <div className="topics-body">
        <fieldset className="topics-filter">
          <legend className="sr-only">{t.grid.filter}</legend>
          <p aria-hidden="true" className="topics-filter-title">
            <Icon name="filter" size={20} />
            {p.category}
          </p>
          <div className="topics-options">
            {(["", ...categories] as Filter[]).map((c) => (
              <label key={c || "all"} className={`topics-option ${count(c) ? "" : "topics-option-empty"}`}>
                <input type="radio" name="category" checked={category === c} onChange={() => setCategory(c)} />
                <span>{c ? topicCategoryLabel(c, lang) : t.grid.all}</span>
                <span className="topics-count">{count(c)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <section ref={results} aria-labelledby="topics-title" className="topics-results">
          <div className="topics-head">
            <h2 id="topics-title" className="text-xl">
              {terms.length ? p.results : category ? topicCategoryLabel(category, lang) : p.list}
            </h2>
            <p role="status" className="text-sm text-muted">
              {p.count(shown.length)}
            </p>
          </div>

          {quests.length === 0 ? <p className="topics-empty">{t.grid.empty}</p> : null}
          {quests.length > 0 && shown.length === 0 ? (
            <div className="topics-empty">
              <p>{terms.length ? p.none(query.trim()) : t.grid.emptyCategory}</p>
              <div className="topics-empty-actions">
                <button
                  type="button"
                  className={btnSecondary}
                  onClick={() => {
                    setQuery("");
                    setCategory("");
                  }}
                >
                  {p.showAll}
                </button>
                {terms.length ? (
                  <Link href={`/search?q=${encodeURIComponent(query.trim())}`} className={btnSecondary}>
                    {p.tryFaq}
                  </Link>
                ) : null}
              </div>
            </div>
          ) : null}

          <ul className="topics-grid">
            {shown.map((q) => (
              <li key={q.id}>
                <Link href={`/topic/${q.slug}`} className="topic-card group">
                  <Cover episodeNo={q.episode_no} coverPath={q.cover_path} />
                  <div className="topic-card-body">
                    <div className="topic-card-meta">
                      <span className="topic-tag">{topicCategoryLabel(q.cat, lang)}</span>
                      {q.duration_sec ? (
                        <span className="topic-time">
                          <Icon name="clock" size={18} />
                          {t.grid.minutes(formatDuration(q.duration_sec))}
                        </span>
                      ) : null}
                    </div>
                    <span className="text-sm font-semibold text-muted">{t.grid.level(q.episode_no)}</span>
                    <h3 className="text-lg group-hover:underline group-hover:underline-offset-4">{q.title}</h3>
                    {q.description ? <p className="line-clamp-2 text-sm text-muted">{q.description}</p> : null}
                    <span className="topic-go">
                      {p.watch}
                      <Icon name="arrow" size={18} />
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
