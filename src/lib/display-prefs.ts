// การตั้งค่าการแสดงผล: ขนาดตัวอักษร 3 ระดับ + ความคมชัดสูง + ธีม (สว่าง/มืด/ตามระบบ) + ลดการเคลื่อนไหว + ระยะห่างข้อความ + ถนอมสายตา เก็บในเครื่อง (localStorage)
// ไฟล์นี้เป็นฟังก์ชันล้วน (ทดสอบได้) ส่วนที่แตะเบราว์เซอร์อยู่ใน use-display-prefs.ts
// ภาษา (ไทย/อังกฤษ) เก็บใน cookie แยกต่างหาก (ดู lib/i18n) เพราะฝั่งเซิร์ฟเวอร์ต้องอ่านค่าเพื่อเรนเดอร์ข้อความ

export const DISPLAY_KEY = "freshy-quest:display:v1";

export const TEXT_SIZES = ["md", "lg", "xl"] as const;
export type TextSize = (typeof TEXT_SIZES)[number];

/** ขนาดตัวอักษรหลักของหน้าเว็บ (ตรงกับ html[data-text] ใน globals.css): ปกติ 100% · ใหญ่ 125% · ใหญ่มาก 150% */
export const TEXT_SIZE_PERCENT: Record<TextSize, number> = { md: 100, lg: 125, xl: 150 };

export const THEMES = ["light", "dark", "system"] as const;
export type ThemePref = (typeof THEMES)[number];

/** ระยะห่างบรรทัด/ตัวอักษร (ตรงกับ html[data-spacing] ใน globals.css): ปกติ · กว้าง · กว้างมาก */
export const SPACINGS = ["normal", "relaxed", "loose"] as const;
export type SpacingPref = (typeof SPACINGS)[number];

/** ถนอมสายตา: ฟิลเตอร์โทนอุ่นลดแสงสีฟ้า (ตรงกับ html[data-comfort] ใน globals.css): ปิด · อ่อน · เข้ม */
export const COMFORTS = ["off", "low", "high"] as const;
export type ComfortPref = (typeof COMFORTS)[number];

export type DisplayPrefs = {
  text: TextSize;
  contrast: boolean;
  theme: ThemePref;
  /** ลดการเคลื่อนไหวและเอฟเฟกต์ (ถ้าเครื่องตั้ง "ลดการเคลื่อนไหว" ไว้ เว็บจะลดให้เองอยู่แล้ว ไม่ว่าสวิตช์นี้เปิดหรือไม่) */
  reduceMotion: boolean;
  spacing: SpacingPref;
  comfort: ComfortPref;
};

// ค่าเริ่มต้น = ตามระบบ: ผู้ใช้ที่ยังไม่เคยเลือกเองจะได้ธีมตามโหมดสว่าง/มืดของเครื่อง (เปลี่ยนตามเครื่องทันที) เลือกสว่าง/มืดเองได้ทุกเมื่อ
export const DEFAULT_PREFS: DisplayPrefs = {
  text: "md",
  contrast: false,
  theme: "system",
  reduceMotion: false,
  spacing: "normal",
  comfort: "off",
};

/** อ่านค่าที่เก็บไว้ ถ้าเสียหรือไม่รู้จัก ใช้ค่าเริ่มต้น (ไม่ทำให้หน้าพัง) */
export function parsePrefs(raw: string | null): DisplayPrefs {
  if (!raw) return DEFAULT_PREFS;
  try {
    const d: unknown = JSON.parse(raw);
    if (typeof d !== "object" || d === null) return DEFAULT_PREFS;
    const o = d as Record<string, unknown>;
    const text = TEXT_SIZES.find((t) => t === o.text) ?? "md";
    const theme = THEMES.find((t) => t === o.theme) ?? DEFAULT_PREFS.theme;
    const spacing = SPACINGS.find((t) => t === o.spacing) ?? "normal";
    const comfort = COMFORTS.find((t) => t === o.comfort) ?? "off";
    return { text, contrast: o.contrast === true, theme, reduceMotion: o.reduceMotion === true, spacing, comfort };
  } catch {
    return DEFAULT_PREFS;
  }
}

/** ธีมที่ใช้จริง: system -> ตามระบบปฏิบัติการของผู้ใช้ */
export function resolveTheme(pref: ThemePref, systemDark: boolean): "light" | "dark" {
  return pref === "system" ? (systemDark ? "dark" : "light") : pref;
}

/** ตั้ง attribute บน <html> ให้ CSS (globals.css) ทำงาน: data-text="lg|xl", data-contrast="high", data-theme="light|dark", data-motion="reduce", data-spacing="relaxed|loose", data-comfort="low|high" */
export function applyPrefs(prefs: DisplayPrefs, root: HTMLElement, systemDark: boolean): void {
  if (prefs.text === "md") root.removeAttribute("data-text");
  else root.setAttribute("data-text", prefs.text);
  if (prefs.contrast) root.setAttribute("data-contrast", "high");
  else root.removeAttribute("data-contrast");
  root.setAttribute("data-theme", resolveTheme(prefs.theme, systemDark));
  if (prefs.reduceMotion) root.setAttribute("data-motion", "reduce");
  else root.removeAttribute("data-motion");
  if (prefs.spacing === "normal") root.removeAttribute("data-spacing");
  else root.setAttribute("data-spacing", prefs.spacing);
  if (prefs.comfort === "off") root.removeAttribute("data-comfort");
  else root.setAttribute("data-comfort", prefs.comfort);
}

/**
 * สคริปต์เล็ก ๆ ที่รันใน <head> ก่อนวาดหน้าจอ เพื่อไม่ให้ขนาดตัวอักษร/สีกระตุกตอนโหลด (โดยเฉพาะธีมมืดไม่ให้ขึ้นขาววาบ)
 * ต้องตรงกับ parsePrefs + applyPrefs ด้านบน (มีเทสต์เทียบ)
 */
export const DISPLAY_INIT_SCRIPT = `try{var d=null;try{d=JSON.parse(localStorage.getItem(${JSON.stringify(DISPLAY_KEY)})||"null")}catch(_){}var e=document.documentElement;if(d){if(d.text==="lg"||d.text==="xl")e.setAttribute("data-text",d.text);if(d.contrast===true)e.setAttribute("data-contrast","high");if(d.reduceMotion===true)e.setAttribute("data-motion","reduce");if(d.spacing==="relaxed"||d.spacing==="loose")e.setAttribute("data-spacing",d.spacing);if(d.comfort==="low"||d.comfort==="high")e.setAttribute("data-comfort",d.comfort)}var t=d&&(d.theme==="light"||d.theme==="dark"||d.theme==="system")?d.theme:"system";if(t==="system")t=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";e.setAttribute("data-theme",t)}catch(_){}`;
