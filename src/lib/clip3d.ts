// คลิป 3D ที่แก้จากช่องกรอกได้ คลิปแรกคือ "ใช้งานระบบ ICIT" ใน public/clip3d/icit.html คลิปอื่นเก็บใน Supabase (ดู lib/clips.ts)
// หน้า Admin เปิดคลิปในกรอบ (iframe) แล้วสั่งแก้ผ่าน window.clipApi ที่ประกาศไว้ท้ายไฟล์ HTML นั้น
// งานที่แก้เก็บในเบราว์เซอร์ (localStorage freshy-quest:clip3d:... และ IndexedDB freshy-quest-clip3d) จนกว่าจะกดเผยแพร่

export type Clip3DTextKind =
  | "chapter" | "title" | "stepNo" | "step" | "cardTop" | "cardBottom" | "label"
  | "boardTitle" | "boardRow" | "mailCard" | "phone" | "typing";

export type Clip3DText = { id: string; kind: Clip3DTextKind; group: string; value: string };

export type Clip3DPicture = { key: string; name: string; src: string; changed: boolean; usedIn: number[] };

/** ภาพหน้าเว็บในฉากหนึ่ง: url = ที่อยู่เว็บบนแถบของจอ (ว่าง = ฉากนี้ไม่โชว์), frames = จำนวนกรอบที่ลากปรับได้ */
export type Clip3DScenePicture = Clip3DPicture & { url: string; frames: number };

export type Clip3DScene = {
  n: number;
  title: string;
  chapter: string;
  hidden: boolean;
  start: number;
  seconds: number;
  edited: boolean;
  texts: Clip3DText[];
  subtitles: string[];
  pages: Clip3DScenePicture[];
  voice: { changed: boolean; none: boolean; src: string; seconds: number };
};

export type Clip3DSettings = { speed: number; music: number; voice: number; sfx: number };
export type Clip3DState = { playing: boolean; scene: number; time: number; total: number; tall: boolean };
export type Clip3DJob = { message: string; bad: boolean; value: number | null };

export type Clip3DApi = {
  ready: Promise<void>;
  scenes(): Clip3DScene[];
  pictures(): Clip3DPicture[];
  settings(): Clip3DSettings;
  total(): number;
  setSetting(key: keyof Clip3DSettings, value: number): void;
  setText(scene: number, id: string, value: string): void;
  setSubtitles(scene: number, lines: string[]): void;
  setPageUrl(scene: number, key: string, value: string): void;
  setPicture(key: string, file: File): Promise<{ small: boolean; sensitive: boolean }>;
  resetPicture(key: string): Promise<void>;
  fit(key: string, scene: number): void;
  /** Blob = เสียงใหม่, "none" = เอาเสียงออก, null = คืนเสียงเดิม คืนค่า false เมื่อเก็บลงเบราว์เซอร์ไม่ได้ */
  setVoice(scene: number, voice: Blob | "none" | null): Promise<boolean>;
  setHidden(scene: number, hidden: boolean): void;
  show(scene: number): void;
  play(scene: number): void;
  pause(): void;
  resetScene(scene: number): Promise<void>;
  resetAll(): Promise<void>;
  saveProject(): Blob;
  openProject(file: File): Promise<void>;
  html(): Blob;
  makeClip(tall: boolean): Promise<{ blob: Blob; name: string } | null>;
  stopClip(): void;
  listen(handlers: { state?: (s: Clip3DState) => void; job?: (j: Clip3DJob) => void; fit?: () => void; full?: (on: boolean) => void }): void;
};

export function clip3dApi(frame: HTMLIFrameElement | null): Clip3DApi | null {
  try {
    return (frame?.contentWindow as (Window & { clipApi?: Clip3DApi }) | null)?.clipApi ?? null;
  } catch {
    return null; // กรอบถูกพาไปหน้าอื่น เช่น หน้าล็อกอินเมื่อเซสชันหมด
  }
}

/** ส่งไฟล์ลงเครื่องผู้ใช้ */
export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
