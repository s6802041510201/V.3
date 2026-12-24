import { trNow } from "@/lib/i18n/tr";
// ตัวกลางคุยกับหน้าแอนิเมชันที่ฝังใน iframe (ฝั่งในดู public/animation/bridge.js)
// - ส่งคำสั่งแล้วรอผลด้วย id (promise) พร้อมเวลาหมดรอ
// - รับข้อความเฉพาะที่มาจาก iframe ที่ผูกไว้เท่านั้น (ตรวจ event.source)
// หมายเหตุ: iframe อยู่ใน sandbox ไม่มี allow-same-origin origin ของมันจึงว่าง ตรวจ origin ไม่ได้ ใช้ตรวจ source แทน

/** โค้ดช็อตที่ต่างจากต้นฉบับ เช่น { "3": "shot(3, {...})", "0": "config({...})" } */
export type ShotCode = Record<string, string>;

export type LoadResult = { applied: number; errors: { shot: number; message: string; line: number | null }[] };
/** gpu = ชื่อการ์ดจอที่เบราว์เซอร์ใช้วาด 3D · software = วาดด้วยซีพียูเพราะไม่ได้ใช้การ์ดจอ (ช้ากว่าหลายเท่า) */
export type AnimationInfo = { total: number; width: number; height: number; shots: number; gpu?: string; software?: boolean };
/** ช็อตหนึ่งช่วงในคลิป dep = ทุกอย่างที่มีผลต่อภาพของช็อตนี้ (เหมือนเดิม = ใช้ภาพที่สร้างไว้แล้วได้) */
export type ShotPlan = { n: number; start: number; end: number; dep: string };
export type PcmResult = { pcm: ArrayBuffer; sampleRate: number; channels: number };

type Pending = { resolve: (v: Record<string, unknown>) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> };

const VERSION = 1;

export class AnimationBridge {
  private pending = new Map<number, Pending>();
  private seq = 0;
  private readonly listener: (e: MessageEvent) => void;

  constructor(
    private readonly iframe: HTMLIFrameElement,
    private readonly events: { onReady: () => void; onCode: (code: ShotCode) => void; onSize?: (height: number) => void },
  ) {
    this.listener = (e: MessageEvent) => {
      if (e.source !== this.iframe.contentWindow) return;
      const m = e.data as Record<string, unknown> | null;
      if (!m || typeof m !== "object" || m.fq !== VERSION) return;
      if (m.type === "ready") return this.events.onReady();
      if (m.type === "code") return this.events.onCode(sanitizeCode(m.code));
      if (m.type === "size") {
        if (typeof m.height === "number" && Number.isFinite(m.height)) this.events.onSize?.(m.height);
        return;
      }
      if ((m.type === "result" || m.type === "error") && typeof m.id === "number") {
        const p = this.pending.get(m.id);
        if (!p) return;
        this.pending.delete(m.id);
        clearTimeout(p.timer);
        if (m.type === "error") p.reject(new Error(typeof m.message === "string" ? m.message : trNow("คำสั่งไม่สำเร็จ")));
        else p.resolve(m);
      }
    };
    window.addEventListener("message", this.listener);
  }

  dispose() {
    window.removeEventListener("message", this.listener);
    for (const p of this.pending.values()) {
      clearTimeout(p.timer);
      p.reject(new Error(trNow("ปิดหน้าแอนิเมชันแล้ว")));
    }
    this.pending.clear();
  }

  private call<T>(type: string, payload: Record<string, unknown> = {}, timeoutMs = 30_000): Promise<T> {
    const win = this.iframe.contentWindow;
    if (!win) return Promise.reject(new Error(trNow("ยังไม่พบหน้าแอนิเมชัน")));
    const id = ++this.seq;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(trNow("หน้าแอนิเมชันไม่ตอบสนอง กรุณาโหลดหน้านี้ใหม่")));
      }, timeoutMs);
      this.pending.set(id, { resolve: resolve as (v: Record<string, unknown>) => void, reject, timer });
      win.postMessage({ fq: VERSION, type, id, ...payload }, "*");
    });
  }

  /** ถามหน้าแอนิเมชันว่าพร้อมหรือยัง (ถ้าพร้อมจะส่ง ready มาให้ใหม่) ใช้กันกรณีหน้านั้นโหลดเสร็จก่อนที่เราเริ่มฟัง */
  hello() {
    this.iframe.contentWindow?.postMessage({ fq: VERSION, type: "hello" }, "*");
  }

  load(code: ShotCode) {
    return this.call<LoadResult & Record<string, unknown>>("load", { code }, 20_000);
  }
  info() {
    return this.call<AnimationInfo & Record<string, unknown>>("info");
  }
  pause() {
    return this.call<Record<string, unknown>>("pause");
  }
  /** เริ่มส่งออก: ล็อกหน้าแก้โค้ด ปรับขนาดผืนวาดเป็น w x h แล้วคืนรายการช็อต (ต้องเรียก endExport เสมอเมื่อจบ) */
  async beginExport(w: number, h: number): Promise<{ total: number; shots: ShotPlan[] }> {
    const r = await this.call<{ total?: number; shots?: ShotPlan[] }>("begin", { w, h }, 60_000);
    const shots = Array.isArray(r.shots) ? r.shots : [];
    const ok = shots.every(
      (s) => Number.isInteger(s.n) && Number.isFinite(s.start) && Number.isFinite(s.end) && s.end > s.start && typeof s.dep === "string",
    );
    if (!ok || shots.length === 0 || typeof r.total !== "number") throw new Error(trNow("อ่านรายการช็อตของคลิปไม่สำเร็จ กรุณารีเฟรชหน้านี้"));
    return { total: r.total, shots };
  }
  endExport() {
    return this.call<Record<string, unknown>>("end", {}, 20_000);
  }
  /** ภาพของเฟรมที่เวลา t วินาที ขนาดตามที่ตั้งใน beginExport (ผู้เรียกต้องเรียก close() เมื่อใช้เสร็จ) */
  async frame(t: number): Promise<ImageBitmap> {
    const r = await this.call<{ bitmap?: ImageBitmap }>("frame", { t }, 60_000);
    if (!r.bitmap) throw new Error(trNow("ไม่ได้รับภาพจากหน้าแอนิเมชัน"));
    return r.bitmap;
  }
  /** เสียงทั้งคลิป: PCM 16 บิตสเตอริโอแบบสลับช่อง */
  async pcm(): Promise<PcmResult> {
    const r = await this.call<Partial<PcmResult>>("pcm", {}, 300_000);
    if (!(r.pcm instanceof ArrayBuffer) || !r.sampleRate || !r.channels) throw new Error(trNow("เรนเดอร์เสียงไม่สำเร็จ"));
    return { pcm: r.pcm, sampleRate: r.sampleRate, channels: r.channels };
  }
}

const SHOT_KEY = /^(0|[1-9][0-9]{0,2})$/;

/** กรองข้อมูลที่ได้จาก iframe: รับเฉพาะคีย์ช็อต (0 = ตั้งค่ารวม, 1-999 = ช็อต) ที่ค่าเป็นข้อความ */
export function sanitizeCode(raw: unknown): ShotCode {
  const out: ShotCode = {};
  if (raw && typeof raw === "object") {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (SHOT_KEY.test(k) && typeof v === "string") out[k] = v;
    }
  }
  return out;
}

/** เทียบเนื้อหาโค้ดสองชุดโดยไม่สนลำดับคีย์ */
export function sameCode(a: ShotCode, b: ShotCode): boolean {
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  return ka.length === kb.length && ka.every((k, i) => k === kb[i] && a[k] === b[k]);
}
