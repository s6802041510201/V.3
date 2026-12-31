"use client";

// ที่เก็บของต้นแบบ: ข้อความอยู่ใน localStorage ส่วนรูปและเสียงที่อัปโหลดอยู่ใน IndexedDB (ของเบราว์เซอร์เครื่องนี้เท่านั้น)
import { useEffect, useState } from "react";
import { type Clip, parseClip } from "@/lib/slides";

const DRAFT_KEY = "freshy-quest:slides:v1";
const DB_NAME = "freshy-quest-slides";
const STORE = "files";

export function loadDraft(): Clip | null {
  try {
    return parseClip(JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null"));
  } catch {
    return null;
  }
}

export function saveDraft(clip: Clip): boolean {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(clip));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // เบราว์เซอร์ไม่อนุญาตให้ใช้ที่เก็บ: ไม่มีอะไรให้ลบ
  }
}

function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(STORE, mode);
      const request = action(tx.objectStore(STORE));
      tx.oncomplete = () => {
        db.close();
        resolve(request.result);
      };
      tx.onabort = tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}

export async function putFile(file: Blob): Promise<string> {
  const ref = `idb:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  await run("readwrite", (s) => s.put(file, ref));
  return ref;
}

/** ลบไฟล์ที่ไม่มีฉากไหนใช้แล้ว */
export async function cleanFiles(clip: Clip): Promise<void> {
  const used = new Set(clip.scenes.flatMap((s) => [s.image, s.audio]));
  const keys = await run("readonly", (s) => s.getAllKeys());
  for (const key of keys) {
    if (!used.has(String(key))) await run("readwrite", (s) => s.delete(key));
  }
}

/** แปลงค่าในข้อมูลเป็น URL ที่ใช้กับ <img> / <audio> ได้ */
export function useAssetUrl(ref: string): string {
  const [loaded, setLoaded] = useState({ ref: "", url: "" });
  useEffect(() => {
    if (!ref.startsWith("idb:")) return;
    let url = "";
    let cancelled = false;
    run("readonly", (s) => s.get(ref))
      .then((blob) => {
        if (cancelled || !(blob instanceof Blob)) return;
        url = URL.createObjectURL(blob);
        setLoaded({ ref, url });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [ref]);
  if (!ref.startsWith("idb:")) return ref;
  return loaded.ref === ref ? loaded.url : "";
}
