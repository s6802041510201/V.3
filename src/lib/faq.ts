// กติกาของคำถามที่พบบ่อย (FAQ) ใช้ร่วมกันทั้งฟอร์มและ API
import { z } from "zod";
import { faqTopicId, faqTopicIds, type FaqTopicId } from "@/lib/faq-topics";
import { tx } from "@/lib/i18n/tr";

export const QUESTION_MAX = 200;
export const ANSWER_MAX = 2000;

export type Faq = { id: string; question: string; answer: string; category: FaqTopicId; media_id: string | null; is_published: boolean; sort_order: number };
/** ค่าที่ฟอร์มแก้ได้ */
export type FaqInput = Pick<Faq, "question" | "answer" | "category" | "media_id" | "is_published">;

export const faqSchema = z.object({
  question: z.string().trim().min(1, tx("กรุณาพิมพ์คำถาม")).max(QUESTION_MAX, tx("คำถามยาวเกิน 200 ตัวอักษร")),
  answer: z.string().trim().min(1, tx("กรุณาพิมพ์คำตอบ")).max(ANSWER_MAX, tx("คำตอบยาวเกิน 2,000 ตัวอักษร")),
  category: z.enum(faqTopicIds as [FaqTopicId, ...FaqTopicId[]]),
  media_id: z.string().uuid().nullable(),
  is_published: z.boolean(),
});

/** base = ค่าตอนเปิดฟอร์ม ไว้ตรวจว่ามีคนอื่นแก้ไปก่อนหรือไม่ */
export const faqUpdateSchema = faqSchema.extend({
  base: z.object({ question: z.string(), answer: z.string(), category: z.string(), media_id: z.string().nullable(), is_published: z.boolean() }).optional(),
});

export const sameFaq = (a: Omit<FaqInput, "category"> & { category: string }, b: FaqInput): boolean => a.question === b.question && a.answer === b.answer && faqTopicId(a.category) === faqTopicId(b.category) && a.media_id === b.media_id && a.is_published === b.is_published;
