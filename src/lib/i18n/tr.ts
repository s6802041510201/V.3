// ตัวแปลข้อความหน้า Admin/Teacher (ไทย -> อังกฤษ)
// วิธีใช้: เขียนข้อความไทยในโค้ดตามเดิมแต่ครอบด้วย tr("ข้อความไทย") ถ้าผู้ใช้เลือกภาษาอังกฤษจะได้คำแปลจาก admin-en.ts
//   ข้อความที่มีค่าแปรผันใช้ {ชื่อ} แล้วส่งค่าเป็นอาร์กิวเมนต์ที่สอง เช่น tr("ลบคลิป “{title}”", { title })
//   ถ้าไม่มีคำแปล (หรือเป็นภาษาไทย) จะแสดงข้อความไทยตามเดิม ไม่ทำให้หน้าพัง
// ฝั่ง Server Component ใช้ getTr() (lib/i18n/server) ฝั่ง Client Component ใช้ useI18n().tr
// trNow ใช้ได้เฉพาะในฟังก์ชันที่ทำงานหลังหน้าโหลดแล้ว (เช่น ตัวจัดการคลิก) เพราะอ่านภาษาจาก <html lang>
import { EN } from "@/lib/i18n/admin-en";
import type { Lang } from "@/lib/i18n/lang";

export type TrVars = Record<string, string | number | null | undefined>;
export type Tr = (th: string, vars?: TrVars) => string;

function fill(text: string, vars?: TrVars): string {
  return vars ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k] ?? "") : m)) : text;
}

export function makeTr(lang: Lang): Tr {
  return (th, vars) => fill(lang === "en" ? (EN[th] ?? th) : th, vars);
}

/** แปลตามภาษาที่หน้าเว็บใช้อยู่ตอนนี้ (อ่านจาก <html lang>) ห้ามเรียกระหว่างเรนเดอร์ เพราะฝั่งเซิร์ฟเวอร์ไม่มี document */
export const trNow: Tr = (th, vars) =>
  makeTr(typeof document !== "undefined" && document.documentElement.lang === "en" ? "en" : "th")(th, vars);

/** ทำเครื่องหมายข้อความไทยในค่าคงที่ระดับโมดูล: คืนข้อความเดิม ไม่แปล (ตัวตรวจ i18n:check จะเก็บคีย์ไว้) แล้วแปลตอนแสดงผลด้วย tr(ค่านั้น) */
export const tx = (th: string): string => th;

/** ภาษาท้องถิ่นสำหรับแสดงวันที่/ตัวเลข: ไทยใช้ปี พ.ศ. */
export function dateLocale(lang: Lang): string {
  return lang === "en" ? "en-GB" : "th-TH";
}

/**
 * แปลข้อความตรวจสอบข้อมูลที่ประกอบจากหลายท่อน เช่น "บท: ชื่อบท: ยาวเกิน 100 ตัวอักษร"
 * แยกตาม ": " แล้วแปลทีละท่อน ท่อนที่มีตัวเลขลองแปลแบบเทมเพลต {n1} {n2} ถ้าแปลไม่ได้จะคงข้อความเดิม
 */
export function trMsg(tr: Tr, msg: string): string {
  const whole = tr(msg);
  if (whole !== msg) return whole;
  return msg
    .split(": ")
    .map((seg) => {
      const direct = tr(seg);
      if (direct !== seg) return direct;
      const nums: string[] = [];
      const key = seg.replace(/\d+/g, (n) => {
        nums.push(n);
        return `{n${nums.length}}`;
      });
      if (!nums.length) return seg;
      const vars: TrVars = {};
      nums.forEach((n, i) => (vars[`n${i + 1}`] = n));
      return tr(key, vars);
    })
    .join(": ");
}
