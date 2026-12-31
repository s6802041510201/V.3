// คลิป 2D แบบแก้ได้: ทุกอย่างที่เห็นบนจอมาจากข้อมูลชุดนี้ ไม่มีการเรนเดอร์เป็นวิดีโอ
/** กรอบเน้นบนรูปหน้าจอ ค่าเป็นสัดส่วน 0–1 ของรูป จึงไม่ขึ้นกับขนาดรูป */
export type Highlight = { x: number; y: number; w: number; h: number };
export type Card = { title: string; value: string };
export type SceneType = "title" | "screen" | "cards";

export type Scene = {
  id: string;
  type: SceneType;
  heading: string;
  /** หัวเรื่อง: ข้อความรอง · รูปหน้าจอ: เลขขั้นตอน · การ์ด: หมายเหตุ */
  sub: string;
  /** ที่อยู่ไฟล์ หรือ "idb:..." สำหรับไฟล์ที่ผู้ใช้อัปโหลดไว้ในเบราว์เซอร์ */
  image: string;
  highlights: Highlight[];
  cards: Card[];
  /** ซับ บรรทัดละหนึ่งประโยค */
  subtitles: string;
  audio: string;
  audioSec: number;
};

export type Clip = { v: 1; scenes: Scene[] };

export const MAX_HIGHLIGHTS = 4;
export const MAX_CARDS = 6;

/** ความยาวฉาก: ตามเสียงพากย์ ถ้าไม่มีเสียงประมาณจากความยาวซับ */
export function sceneSeconds(scene: Scene): number {
  if (scene.audio && scene.audioSec > 0) return scene.audioSec + 1;
  return Math.max(5, scene.subtitles.length * 0.09 + 1.5);
}

/** ประโยคซับ ณ เวลา t โดยแบ่งเวลาตามความยาวของแต่ละประโยค */
export function subtitleAt(scene: Scene, t: number): string {
  const lines = scene.subtitles.split("\n").map((s) => s.trim()).filter(Boolean);
  if (!lines.length) return "";
  const speech = Math.max(1, sceneSeconds(scene) - 1);
  const total = lines.reduce((n, l) => n + l.length, 0);
  let end = 0;
  for (const line of lines) {
    end += (line.length / total) * speech;
    if (t < end) return line;
  }
  return lines[lines.length - 1];
}

/** กรอบที่กำลังเน้น ณ เวลา t (-1 = ยังไม่เน้น) */
export function highlightAt(scene: Scene, t: number): number {
  const n = scene.highlights.length;
  const p = t / sceneSeconds(scene);
  if (!n || p < 0.25) return -1;
  return Math.min(n - 1, Math.floor(((p - 0.25) / 0.75) * n));
}

const isText = (v: unknown): v is string => typeof v === "string";

/** ตรวจข้อมูลที่อ่านจากเบราว์เซอร์ ถ้ารูปแบบผิดคืน null */
export function parseClip(value: unknown): Clip | null {
  const clip = value as Clip | null;
  if (!clip || clip.v !== 1 || !Array.isArray(clip.scenes) || !clip.scenes.length) return null;
  const ok = clip.scenes.every(
    (s) =>
      s &&
      ["title", "screen", "cards"].includes(s.type) &&
      [s.id, s.heading, s.sub, s.image, s.subtitles, s.audio].every(isText) &&
      typeof s.audioSec === "number" &&
      Array.isArray(s.highlights) &&
      s.highlights.every((h) => h && [h.x, h.y, h.w, h.h].every((n) => Number.isFinite(n))) &&
      Array.isArray(s.cards) &&
      s.cards.every((c) => c && isText(c.title) && isText(c.value)),
  );
  return ok ? clip : null;
}
