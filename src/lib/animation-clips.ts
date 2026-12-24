import { trNow } from "@/lib/i18n/tr";
// เตรียมไฟล์ .html ของคลิปก่อนฝังใน iframe: ตรวจว่าเป็นคลิปจากแม่แบบเดียวกัน และฝังสะพาน (bridge.js) เข้าไปในไฟล์
//
// ทำไมฝังแบบ inline แล้วโหลดผ่าน blob URL: ไฟล์คลิปของ Admin เก็บในบัคเก็ตส่วนตัว (ต้องล็อกอินถึงอ่านได้)
// หน้านอกจึงดาวน์โหลดด้วยสิทธิ์ของ Admin เอง แล้วส่งให้ iframe (sandbox ไม่มี allow-same-origin) เป็น blob
// ภายใน blob นั้นโหลดไฟล์อื่นด้วย path สัมพัทธ์ไม่ได้ จึงต้องฝังโค้ดสะพานลงไปในไฟล์เลย

/** ข้อความผิดพลาดภาษาไทยถ้าไฟล์ไม่ใช่คลิปจากแม่แบบ ถ้าใช้ได้คืน null */
export function inspectClipHtml(text: string): string | null {
  if (!/<html[\s>]/i.test(text)) return trNow("ไฟล์นี้ไม่ใช่หน้า HTML");
  if (!text.includes("__film") || !/<script[^>]*\bclass=["']shot["']/i.test(text))
    return trNow("ไฟล์นี้ไม่ใช่คลิปที่สร้างจากแม่แบบ (Prompt_Master) เครื่องมือรองรับเฉพาะคลิปที่มีหน้าแก้โค้ดทีละช็อตแบบเดียวกับ ICIT EP.01");
  return null;
}

// กันไม่ให้ตัวคลิปติดต่อออกนอกไฟล์ตัวเอง: ไม่โหลดอะไรจากอินเทอร์เน็ต ไม่ส่งข้อมูลออก (เพิ่มจาก sandbox ของ iframe อีกชั้น)
// ที่ต้องเปิดไว้: สคริปต์ inline/eval (หน้าแก้โค้ดรันโค้ดช็อต), ข้อมูล data:/blob: (ภาพ เสียง ฟอนต์ ที่ฝังมาในไฟล์)
const CSP =
  "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; " +
  "img-src data: blob:; media-src data: blob:; font-src data:; connect-src data: blob:; worker-src blob:; " +
  "form-action 'none'; base-uri 'none'";

const BRIDGE_TAG = /<script[^>]*src=["']\/animation\/bridge\.js["'][^>]*>\s*<\/script>/gi;

/** ได้เอกสาร HTML ที่พร้อมใส่ iframe: ตัดแท็ก bridge เดิม (ถ้ามี) ใส่ CSP ที่หัวไฟล์ และฝัง bridge แบบ inline ท้ายไฟล์ */
export function buildClipDocument(html: string, bridgeJs: string): string {
  let out = html.replace(BRIDGE_TAG, "");

  const csp = `<meta http-equiv="Content-Security-Policy" content="${CSP}">`;
  const head = /<head[^>]*>/i.exec(out);
  out = head ? out.slice(0, head.index + head[0].length) + csp + out.slice(head.index + head[0].length) : csp + out;

  const script = `<script>${bridgeJs.replace(/<\/script/gi, "<\\/script")}</script>`;
  const end = out.lastIndexOf("</body>");
  return end >= 0 ? out.slice(0, end) + script + out.slice(end) : out + script;
}

/** ที่เก็บไฟล์ในบัคเก็ต: ชื่อสุ่ม (uuid) กันชนกันและไม่เปิดเผยชื่อไฟล์เดิม */
export function buildClipPath(): string {
  return `clips/${crypto.randomUUID()}.html`;
}
