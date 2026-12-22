import type { Lang } from "@/lib/i18n/lang";

const categories = [
  { id: "study", th: "การเรียน", en: "Study", match: /ลงทะเบียน|ผลการศึกษา|ผลการเรียน|เข้าสอบ|กฎ.*สอบ|registration|exam/i },
  { id: "technology", th: "ระบบและเทคโนโลยี", en: "Systems and technology", match: /icit|สมรรถนะ.*ดิจิทัล|digital|เทคโนโลยี/i },
  { id: "services", th: "บริการมหาวิทยาลัย", en: "University services", match: /ห้องสมุด|จองห้อง|พื้นที่.*เรียนรู้|ขอเอกสาร|ติดต่อหน่วยงาน|library|document/i },
  { id: "life", th: "การใช้ชีวิต", en: "Campus life", match: /แต่งกาย|สุขภาพ|สวัสดิการ|uniform|health/i },
  { id: "funding", th: "ทุนการศึกษา", en: "Scholarships", match: /ทุนการศึกษา|กองทุน|กู้ยืม|scholarship|loan/i },
] as const;

export type TopicCategory = (typeof categories)[number]["id"] | "other";

export function topicCategory(title: string, category: string): TopicCategory {
  const normalized = category.trim().toLowerCase();
  const explicit = categories.find((item) => item.id === normalized || item.th === normalized || item.en.toLowerCase() === normalized);
  return explicit?.id ?? categories.find((item) => item.match.test(title))?.id
    ?? categories.find((item) => item.match.test(category))?.id ?? "other";
}

export function topicCategoryLabel(id: TopicCategory, lang: Lang): string {
  if (id === "other") return lang === "th" ? "อื่น ๆ" : "Other";
  const item = categories.find((category) => category.id === id)!;
  return lang === "th" ? item.th : item.en;
}

export const topicCategoryOrder: readonly TopicCategory[] = [...categories.map((item) => item.id), "other"];
