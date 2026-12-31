// ช่องทางติดต่อหน่วยงานที่นักศึกษาใหม่ใช้บ่อย แสดงในหน้า ค้นหา / FAQ
// แก้เบอร์หรือเพิ่มหน่วยงานที่ไฟล์นี้ที่เดียว (ช่องทางเฉพาะของแต่ละหัวข้อ กรอกในหลังบ้านและแสดงในหน้าหัวข้อนั้น)
// ที่มา: เว็บไซต์ทางการของแต่ละหน่วยงาน ตรวจเมื่อ 31 ธ.ค. 2569 (ICIT มาจากบทวิดีโอของโครงงาน)
import type { IconName } from "@/components/ui/Icon";

type Text = { th: string; en: string };
export type Office = {
  icon: IconName;
  topic: Text;
  unit: Text;
  /** เบอร์ต่อจากเบอร์กลาง เช่น "2211" หรือ "1621–1635" */
  ext?: string;
  line?: { id: string; url: string };
};

/** เบอร์กลาง มจพ. */
export const MAIN_PHONE = "0 2555 2000";

/** กดจากมือถือแล้วโทรเบอร์กลาง เว้นจังหวะ แล้วกดเบอร์ต่อให้ (ถ้าเป็นช่วง ใช้เบอร์แรก) */
export const phoneHref = (ext: string): string => `tel:${MAIN_PHONE.replace(/\D/g, "")},${ext.match(/\d+/)?.[0] ?? ""}`;

export const OFFICES: Office[] = [
  {
    icon: "monitor",
    topic: { th: "บัญชี WiFi และระบบไอที", en: "Accounts, WiFi and IT systems" }, // i18n-ignore: มีสองภาษาในตัว
    unit: { th: "ICIT Help Center", en: "ICIT Help Center" },
    ext: "2211",
    line: { id: "@icitkmutnb", url: "https://line.me/R/ti/p/@icitkmutnb" },
  },
  {
    icon: "draft",
    topic: { th: "ลงทะเบียน เกรด และเอกสาร", en: "Registration, grades and documents" }, // i18n-ignore: มีสองภาษาในตัว
    unit: { th: "กองบริการการศึกษา", en: "Academic Services Division" }, // i18n-ignore: มีสองภาษาในตัว
    ext: "1621–1635",
  },
  {
    icon: "book",
    topic: { th: "ห้องสมุด", en: "Library" }, // i18n-ignore: มีสองภาษาในตัว
    unit: { th: "สำนักหอสมุดกลาง", en: "Central Library" }, // i18n-ignore: มีสองภาษาในตัว
    ext: "2147",
  },
  {
    icon: "cap",
    topic: { th: "ทุน กยศ. และการแต่งกาย", en: "Scholarships, student loans and dress code" }, // i18n-ignore: มีสองภาษาในตัว
    unit: { th: "กองกิจการนักศึกษา", en: "Student Affairs Division" }, // i18n-ignore: มีสองภาษาในตัว
    line: { id: "@sa.kmutnb", url: "https://lin.ee/Ljjx2C1" },
  },
  {
    icon: "health",
    topic: { th: "เจ็บป่วยและประกันอุบัติเหตุ", en: "Illness and accident insurance" }, // i18n-ignore: มีสองภาษาในตัว
    unit: { th: "กลุ่มงานบริการสุขภาพ", en: "Health Services" }, // i18n-ignore: มีสองภาษาในตัว
    ext: "1126",
  },
];
