// ที่เก็บช็อตที่เข้ารหัสเป็นวิดีโอแล้ว (IndexedDB ในเบราว์เซอร์เครื่องนี้ ไม่ขึ้นเซิร์ฟเวอร์)
// ใช้ให้การส่งออกครั้งถัดไปสร้างภาพใหม่เฉพาะช็อตที่แก้ และทำต่อจากเดิมได้เมื่อยกเลิกหรือปิดหน้าไปกลางคัน
// ถ้าใช้ IndexedDB ไม่ได้ (โหมดไม่ระบุตัวตน พื้นที่เต็ม) ทุกฟังก์ชันจะข้ามไป การส่งออกยังทำงานได้ แค่ไม่มีของเก่าให้ใช้ซ้ำ

/** วิดีโอของช็อตเดียว: ข้อมูลที่เข้ารหัสแล้วต่อกันเป็นก้อนเดียว ช็อตเริ่มด้วยคีย์เฟรมเสมอ จึงนำไปต่อกันได้โดยไม่เข้ารหัสซ้ำ */
export type Segment = {
  key: string;
  /** คลิป + คุณภาพ ใช้ลบของเก่าที่ไม่ใช้แล้ว */
  group: string;
  savedAt: number;
  config: VideoDecoderConfig;
  data: Uint8Array<ArrayBuffer>;
  /** แต่ละเฟรมตามลำดับในก้อนข้อมูล: ขนาด (ไบต์) เป็นคีย์เฟรมไหม และเป็นเฟรมที่เท่าไรของช็อต */
  packets: { size: number; key: boolean; index: number }[];
};

const DB = "fq-animation-export";
const STORE = "segments";
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "key" }).createIndex("group", "group");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.onblocked = () => reject(new Error("blocked"));
  });
}

async function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T> | null): Promise<T | undefined> {
  const db = await open();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req?.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function readSegment(key: string): Promise<Segment | null> {
  try {
    return (await run<Segment | undefined>("readonly", (s) => s.get(key))) ?? null;
  } catch {
    return null;
  }
}

export async function saveSegment(segment: Segment): Promise<void> {
  try {
    await run("readwrite", (s) => s.put(segment));
  } catch {
    /* เก็บไม่ได้ก็แค่ต้องสร้างใหม่ครั้งหน้า */
  }
}

/** หลังส่งออกสำเร็จ: ลบช็อตรุ่นเก่าของคลิป/คุณภาพเดียวกันที่ไม่ได้ใช้ และของทุกคลิปที่เก่ากว่า 30 วัน */
export async function pruneSegments(group: string, keep: Set<string>): Promise<void> {
  try {
    const oldest = Date.now() - MAX_AGE_MS;
    await run("readwrite", (s) => {
      const cursor = s.openCursor();
      cursor.onsuccess = () => {
        const c = cursor.result;
        if (!c) return;
        const seg = c.value as Segment;
        if (!keep.has(seg.key) && (seg.group === group || seg.savedAt < oldest)) c.delete();
        c.continue();
      };
      return null;
    });
  } catch {
    /* ไม่เป็นไร */
  }
}

export async function sha256(text: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
}
