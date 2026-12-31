// กลุ่มของคำถามที่พบบ่อย ตรงกับ 10 หัวข้อในเล่มโครงงาน (เก็บ id ไว้ในคอลัมน์ faqs.category)
// คำถามที่ไม่ได้เลือกหัวข้อ (category ว่าง) จะอยู่ในกลุ่ม "คำถามทั่วไป" ท้ายสุด
import type { IconName } from "@/components/ui/Icon";
import type { Lang } from "@/lib/i18n/lang";

const topics = [
  { id: "icit", icon: "key", th: "การใช้ระบบ ICIT", en: "ICIT accounts and systems" },
  { id: "uniform", icon: "shirt", th: "การแต่งกาย", en: "Dress code" },
  { id: "rooms", icon: "door", th: "การจองห้องและพื้นที่เรียนรู้", en: "Room booking and learning spaces" },
  { id: "library", icon: "book", th: "ห้องสมุดและแหล่งเรียนรู้", en: "Library and learning resources" },
  { id: "register", icon: "draft", th: "การลงทะเบียนเรียนและผลการศึกษา", en: "Course registration and grades" },
  { id: "exam", icon: "checklist", th: "กฎระเบียบการเข้าสอบ", en: "Exam rules" },
  { id: "digital", icon: "monitor", th: "การทดสอบสมรรถนะด้านดิจิทัล", en: "Digital Literacy Test" },
  { id: "documents", icon: "file", th: "การขอเอกสารและติดต่อหน่วยงาน", en: "Documents and university offices" },
  { id: "health", icon: "health", th: "บริการสุขภาพและสวัสดิการ", en: "Health services and welfare" },
  { id: "funding", icon: "cap", th: "ทุนการศึกษาและกองทุนกู้ยืม", en: "Scholarships and student loans" },
] as const satisfies readonly { id: string; icon: IconName; th: string; en: string }[];

export type FaqTopicId = (typeof topics)[number]["id"] | "";

export const faqTopicIds: readonly FaqTopicId[] = [...topics.map((t) => t.id), ""];

/** ค่าที่ไม่รู้จัก ถือว่าเป็นคำถามทั่วไป */
export const faqTopicId = (category: string | null | undefined): FaqTopicId => faqTopicIds.find((id) => id === category) ?? "";
export const faqTopicIcon = (id: FaqTopicId): IconName => topics.find((t) => t.id === id)?.icon ?? "faq";
export function faqTopicLabel(id: FaqTopicId, lang: Lang): string {
  const topic = topics.find((t) => t.id === id);
  return topic ? topic[lang === "th" ? "th" : "en"] : lang === "th" ? "คำถามทั่วไป" : "General questions";
}
