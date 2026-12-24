// ส่งออกแอนิเมชันเป็นไฟล์ MP4 (H.264 + AAC) ในเบราว์เซอร์ ไม่ใช้เซิร์ฟเวอร์
// วิธี: แบ่งคลิปเป็นช็อต สร้างภาพและเข้ารหัสทีละช็อตด้วย WebCodecs แล้วต่อทุกช็อตเป็นไฟล์เดียวโดยไม่เข้ารหัสซ้ำ
//       ช็อตที่เสร็จแล้วเก็บไว้ในเบราว์เซอร์ (animation-cache.ts) ครั้งต่อไปจึงสร้างใหม่เฉพาะช็อตที่แก้
//       เสียงเรนเดอร์ใหม่ทั้งคลิปทุกครั้งด้วย OfflineAudioContext ในหน้าแอนิเมชัน แล้วเข้ารหัส AAC
// เหตุผลที่คุมบิตเรตเอง: บัคเก็ต media รับไฟล์ละไม่เกิน 50 MiB และรับเฉพาะ video/mp4
//   (ทดสอบกับเฟรมจริงของคลิปนี้: 720p ที่ ~1.4 Mbps ได้ SSIM ราว 0.99 ความยาว 4 นาทีรวมเสียงราว 45 MB)
import type { AnimationBridge, ShotPlan } from "@/lib/animation-bridge";
import { pruneSegments, readSegment, saveSegment, sha256, type Segment } from "@/lib/animation-cache";
import { MAX_UPLOAD_BYTES } from "@/lib/storage";

import { trNow, tx } from "@/lib/i18n/tr";
export const OUT_WIDTH = 1280;
export const OUT_HEIGHT = 720;
/** เพิ่มเลขนี้เมื่อแก้วิธีวาดหรือเข้ารหัส (bridge.js หรือไฟล์นี้) เพื่อไม่ให้นำช็อตที่สร้างด้วยวิธีเก่ามาต่อกับของใหม่ */
const RENDER_VERSION = 1;
const KEYFRAME_SECONDS = 2;

export type ExportQuality = "standard" | "small";

export const QUALITY: Record<ExportQuality, { label: string; fps: number; videoBps: number; audioBps: number }> = {
  standard: { label: tx("มาตรฐาน (30 เฟรมต่อวินาที)"), fps: 30, videoBps: 1_400_000, audioBps: 96_000 },
  small: { label: tx("ประหยัดพื้นที่และเร็วกว่า (24 เฟรมต่อวินาที)"), fps: 24, videoBps: 1_000_000, audioBps: 96_000 },
};

export type ExportProgress = { fraction: number; label: string };
export type ExportResult = { blob: Blob; seconds: number; shots: number; rendered: number };

export class ExportCancelled extends Error {
  constructor() {
    super(trNow("ยกเลิกการส่งออกแล้ว"));
  }
}

/** ตรวจว่าเบราว์เซอร์ทำได้ไหมก่อนเริ่ม คืนข้อความภาษาไทยถ้าทำไม่ได้ */
export function exportSupportProblem(): string | null {
  if (typeof VideoEncoder === "undefined" || typeof AudioEncoder === "undefined")
    return trNow("เบราว์เซอร์นี้ส่งออกวิดีโอไม่ได้ กรุณาใช้ Google Chrome หรือ Microsoft Edge รุ่นล่าสุดบนคอมพิวเตอร์");
  return null;
}

/**
 * first/count = ตำแหน่งและจำนวนเฟรมในคลิป · render = จำนวนเฟรมที่สร้างเก็บไว้
 * ถ้าความยาวช็อตหารด้วยเฟรมเรตไม่ลงตัว count จะต่างกันได้ 1 เฟรมตามตำแหน่งในคลิป จึงสร้างเต็มไว้แล้วตัดเฟรมท้ายออกตอนรวม
 * (แก้ความยาวช็อตหนึ่ง ช็อตถัดไปที่แค่เลื่อนเวลาจึงไม่ต้องสร้างใหม่)
 */
type Job = ShotPlan & { key: string; first: number; count: number; render: number };

/** ลายเซ็นของตัวเข้ารหัส: ช็อตที่ลายเซ็นต่างกันนำมาต่อในไฟล์เดียวไม่ได้ (เช่น เปลี่ยนการ์ดจอหรืออัปเดตเบราว์เซอร์) */
function signature(c: VideoDecoderConfig): string {
  const d = c.description;
  const bytes = !d ? [] : ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : new Uint8Array(d);
  return `${c.codec}:${Array.from(bytes).join(",")}`;
}

async function pickEncoderConfig(q: { fps: number; videoBps: number }): Promise<VideoEncoderConfig> {
  // H.264 High, Main, Baseline ตามลำดับคุณภาพ
  for (const codec of ["avc1.64001f", "avc1.4d001f", "avc1.42e01f"]) {
    const config: VideoEncoderConfig = {
      codec,
      width: OUT_WIDTH,
      height: OUT_HEIGHT,
      bitrate: q.videoBps,
      framerate: q.fps,
      avc: { format: "avc" },
    };
    const r = await VideoEncoder.isConfigSupported(config).catch(() => null);
    if (r?.supported) return config;
  }
  throw new Error(trNow("เบราว์เซอร์นี้เข้ารหัสวิดีโอ H.264 ไม่ได้ ซึ่งเป็นรูปแบบเดียวที่ระบบรับ กรุณาใช้ Chrome หรือ Edge รุ่นล่าสุด"));
}

/** ตัวเข้ารหัสที่รับภาพทีละช็อต แล้วคืนข้อมูลของช็อตนั้นเป็นก้อนเดียว */
class ShotEncoder {
  private readonly encoder: VideoEncoder;
  private failure: Error | null = null;
  private config: VideoDecoderConfig | null = null;
  private chunks: { data: Uint8Array<ArrayBuffer>; key: boolean; index: number }[] = [];
  private clock = 0; // นับเฟรมต่อเนื่องข้ามช็อต ตัวเข้ารหัสต้องได้เวลาที่เพิ่มขึ้นเสมอ
  private base = 0;

  constructor(
    config: VideoEncoderConfig,
    private readonly fps: number,
  ) {
    this.encoder = new VideoEncoder({
      output: (chunk, meta) => {
        if (meta?.decoderConfig) this.config = meta.decoderConfig;
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        this.chunks.push({ data, key: chunk.type === "key", index: Math.round((chunk.timestamp * this.fps) / 1e6) - this.base });
      },
      error: (e) => {
        this.failure = e;
      },
    });
    this.encoder.configure(config);
  }

  private check() {
    if (this.failure) throw this.failure;
  }

  async add(image: ImageBitmap | OffscreenCanvas, indexInShot: number) {
    this.check();
    // ไม่ให้ภาพค้างในคิวเกิน 4 ภาพ กันหน่วยความจำเต็ม
    while (this.encoder.encodeQueueSize > 4) {
      await new Promise<void>((resolve) => {
        const t = setTimeout(resolve, 200);
        this.encoder.addEventListener(
          "dequeue",
          () => {
            clearTimeout(t);
            resolve();
          },
          { once: true },
        );
      });
      this.check();
    }
    const frame = new VideoFrame(image, {
      timestamp: Math.round((this.clock * 1e6) / this.fps),
      duration: Math.round(1e6 / this.fps),
    });
    this.clock++;
    this.encoder.encode(frame, { keyFrame: indexInShot % (this.fps * KEYFRAME_SECONDS) === 0 });
    frame.close();
  }

  /** รอให้เข้ารหัสครบ แล้วคืนข้อมูลของช็อตที่เพิ่งป้อน */
  async finish(): Promise<Pick<Segment, "config" | "data" | "packets">> {
    await this.encoder.flush().catch((e) => {
      throw this.failure ?? e;
    });
    this.check();
    const chunks = this.chunks;
    this.chunks = [];
    this.base = this.clock;
    // เฟรมต้องออกมาตามลำดับเวลา (ไม่มี B-frame) จึงจะตัดเฟรมท้ายและต่อช็อตได้ถูกต้อง
    if (!this.config || !chunks[0]?.key || chunks.some((c, i) => c.index !== i)) throw new Error(trNow("เข้ารหัสวิดีโอไม่สำเร็จ กรุณาลองอีกครั้ง"));
    const data = new Uint8Array(chunks.reduce((n, c) => n + c.data.length, 0));
    let at = 0;
    for (const c of chunks) {
      data.set(c.data, at);
      at += c.data.length;
    }
    return { config: this.config, data, packets: chunks.map((c) => ({ size: c.data.length, key: c.key, index: c.index })) };
  }

  /** เข้ารหัสภาพเปล่า 1 ภาพเพื่อดูลายเซ็นของตัวเข้ารหัสก่อนเริ่มงานจริง */
  async probe(): Promise<string> {
    const canvas = new OffscreenCanvas(OUT_WIDTH, OUT_HEIGHT);
    canvas.getContext("2d")?.fillRect(0, 0, OUT_WIDTH, OUT_HEIGHT);
    await this.add(canvas, 0);
    return signature((await this.finish()).config);
  }

  close() {
    if (this.encoder.state !== "closed") this.encoder.close();
  }
}

export async function exportAnimationMp4(opts: {
  bridge: AnimationBridge;
  quality: ExportQuality;
  /** ชื่อคลิป และลายนิ้วมือของไฟล์คลิป (ไฟล์เปลี่ยน = เริ่มสร้างใหม่ทั้งหมด) */
  clip: { slug: string; hash: string };
  /** ไม่ใช้ช็อตที่เก็บไว้ สร้างใหม่ทั้งคลิป */
  fresh?: boolean;
  onProgress: (p: ExportProgress) => void;
  signal: AbortSignal;
}): Promise<ExportResult> {
  const { bridge, onProgress, signal } = opts;
  const problem = exportSupportProblem();
  if (problem) throw new Error(problem);
  const q = QUALITY[opts.quality];
  const stop = () => {
    if (signal.aborted) throw new ExportCancelled();
  };

  const mb = await import("mediabunny");
  const encoderConfig = await pickEncoderConfig(q);
  const audioCfg = { numberOfChannels: 2, sampleRate: 44100, bitrate: q.audioBps };
  if (!(await mb.canEncodeAudio("aac", audioCfg))) {
    // บางเครื่องไม่มีตัวเข้ารหัส AAC ในเบราว์เซอร์ ใช้ตัวเสริมที่โหลดมาพร้อมเว็บ (โหลดเมื่อจำเป็นเท่านั้น)
    const { registerAacEncoder } = await import("@mediabunny/aac-encoder");
    registerAacEncoder();
    if (!(await mb.canEncodeAudio("aac", audioCfg))) throw new Error(trNow("เข้ารหัสเสียง AAC ไม่สำเร็จบนเครื่องนี้"));
  }

  onProgress({ fraction: 0, label: trNow("กำลังเตรียมหน้าแอนิเมชัน") });
  let encoder: ShotEncoder | null = null;
  try {
    const plan = await bridge.beginExport(OUT_WIDTH, OUT_HEIGHT);
    stop();
    const group = `${opts.clip.slug}:${opts.quality}`;
    const jobs: Job[] = [];
    for (const s of plan.shots) {
      const first = Math.round(s.start * q.fps);
      const count = Math.round(s.end * q.fps) - first;
      if (count < 1) continue;
      const render = Math.max(count, Math.ceil((s.end - s.start) * q.fps - 1e-6));
      const key = await sha256(JSON.stringify([RENDER_VERSION, opts.clip.hash, OUT_WIDTH, OUT_HEIGHT, encoderConfig, render, s.dep]));
      jobs.push({ ...s, key, first, count, render });
    }

    onProgress({ fraction: 0.01, label: trNow("กำลังเรนเดอร์เสียง") });
    const audio = await bridge.pcm();
    stop();

    const segments = new Map<string, Segment>();
    if (!opts.fresh) {
      for (const j of jobs) {
        const seg = await readSegment(j.key);
        if (seg && seg.packets.length === j.render) segments.set(j.key, seg);
      }
    }
    // ช็อตที่เก็บไว้ต้องมาจากตัวเข้ารหัสแบบเดียวกัน ไม่อย่างนั้นต่อเป็นไฟล์เดียวไม่ได้ ช็อตที่ไม่ตรงจะสร้างใหม่
    const signatures = new Set([...segments.values()].map((s) => signature(s.config)));
    let sig = [...signatures][0] ?? "";
    if (segments.size < jobs.length || signatures.size > 1) {
      encoder = new ShotEncoder(encoderConfig, q.fps);
      sig = await encoder.probe();
      for (const [k, s] of segments) if (signature(s.config) !== sig) segments.delete(k);
    }

    const missing = jobs.filter((j) => !segments.has(j.key));
    const total = missing.reduce((n, j) => n + j.render, 0);
    const reused = jobs.length - missing.length;
    let done = 0;
    let waitMs = 0;
    let encodeMs = 0;
    for (const [m, job] of missing.entries()) {
      const at = (i: number) => Math.min(job.start + i / q.fps, job.end - 0.001);
      // ขอภาพถัดไปล่วงหน้าระหว่างที่ภาพปัจจุบันกำลังเข้ารหัส
      const request = (i: number) => {
        const p = bridge.frame(at(i));
        p.catch(() => undefined); // กันข้อผิดพลาดที่ไม่มีใครรอ (ถ้ายกเลิกกลางคัน)
        return p;
      };
      let next: Promise<ImageBitmap> | null = request(0);
      try {
        for (let i = 0; i < job.render; i++) {
          stop();
          const t0 = performance.now();
          const bmp: ImageBitmap = await next!;
          next = i + 1 < job.render ? request(i + 1) : null;
          const t1 = performance.now();
          try {
            await encoder!.add(bmp, i);
          } finally {
            bmp.close();
          }
          waitMs += t1 - t0;
          encodeMs += performance.now() - t1;
          done++;
          if (done % 5 === 0 || done === total) {
            onProgress({
              fraction: 0.03 + 0.93 * (done / total),
              label:
                reused > 0
                  ? trNow("กำลังสร้างช็อตที่ {n} ({m}/{count} ช็อตที่ต้องสร้าง ใช้ของเดิม {reused} ช็อต)", { n: job.n, m: m + 1, count: missing.length, reused })
                  : trNow("กำลังสร้างช็อตที่ {n} จาก {count} ช็อต", { n: job.n, count: missing.length }),
            });
          }
        }
      } finally {
        // ถ้าหยุดกลางคันและมีภาพที่ขอล่วงหน้าค้างอยู่ ให้ปิดทิ้งเพื่อคืนหน่วยความจำ
        if (next) next.then((b) => b.close()).catch(() => undefined);
      }
      const seg: Segment = { key: job.key, group, savedAt: Date.now(), ...(await encoder!.finish()) };
      if (signature(seg.config) !== sig || seg.packets.length !== job.render)
        throw new Error(trNow("เข้ารหัสวิดีโอไม่สำเร็จ กรุณาลองอีกครั้ง"));
      segments.set(job.key, seg);
      await saveSegment(seg);
    }
    encoder?.close();
    encoder = null;
    // ดูได้ใน Console ของเบราว์เซอร์: wait-frame = รอหน้าแอนิเมชันวาด · encode = รอตัวเข้ารหัส
    console.info(
      `[export] rendered ${missing.length}/${jobs.length} shots · ${total} frames · wait-frame ${Math.round(waitMs)} ms · encode ${Math.round(encodeMs)} ms`,
    );
    stop();

    onProgress({ fraction: 0.97, label: trNow("กำลังรวมไฟล์") });
    const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }), target: new mb.BufferTarget() });
    try {
      const video = new mb.EncodedVideoPacketSource("avc");
      const sound = new mb.AudioSampleSource({ codec: "aac", bitrate: q.audioBps });
      output.addVideoTrack(video, { frameRate: q.fps });
      output.addAudioTrack(sound);
      await output.start();

      const lastFrame = Math.max(...jobs.map((j) => j.first + j.count));
      const pcm = new Int16Array(audio.pcm);
      const { sampleRate: rate, channels: ch } = audio;
      const samples = Math.min(Math.floor(pcm.length / ch), Math.round((lastFrame / q.fps) * rate));
      for (let f = 0; f < samples; f += rate) {
        stop();
        const end = Math.min(samples, f + rate);
        const sample = new mb.AudioSample({
          data: pcm.slice(f * ch, end * ch),
          format: "s16",
          numberOfChannels: ch,
          sampleRate: rate,
          timestamp: f / rate,
        });
        await sound.add(sample);
        sample.close();
      }
      sound.close();

      let sequence = 0;
      for (const job of jobs) {
        stop();
        const seg = segments.get(job.key)!;
        let offset = 0;
        for (const p of seg.packets.slice(0, job.count)) {
          const packet = new mb.EncodedPacket(
            seg.data.subarray(offset, offset + p.size),
            p.key ? "key" : "delta",
            (job.first + p.index) / q.fps,
            1 / q.fps,
            sequence,
          );
          await video.add(packet, sequence === 0 ? { decoderConfig: seg.config } : undefined);
          offset += p.size;
          sequence++;
        }
      }
      video.close();
      stop();
      await output.finalize();
      const buffer = (output.target as InstanceType<typeof mb.BufferTarget>).buffer;
      if (!buffer) throw new Error(trNow("รวมไฟล์ไม่สำเร็จ"));
      await pruneSegments(group, new Set(jobs.map((j) => j.key)));
      onProgress({ fraction: 1, label: trNow("เสร็จแล้ว") });
      return {
        blob: new Blob([buffer], { type: "video/mp4" }),
        seconds: lastFrame / q.fps,
        shots: jobs.length,
        rendered: missing.length,
      };
    } catch (e) {
      await output.cancel().catch(() => undefined);
      throw e;
    }
  } finally {
    encoder?.close();
    await bridge.endExport().catch(() => undefined);
  }
}

/** ขนาดไฟล์ที่เหลือก่อนชน 50 MB (ติดลบ = เกิน) */
export function bytesLeft(size: number): number {
  return MAX_UPLOAD_BYTES - size;
}
