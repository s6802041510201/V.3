"use client";

// หน้าฟอร์มแก้คลิป 2D: แก้คำ รูป กรอบเน้น และเสียง โดยไม่ต้องเขียนโค้ด
import { useCallback, useEffect, useRef, useState } from "react";
import HighlightPicker from "@/components/slides/HighlightPicker";
import SlidePlayer from "@/components/slides/SlidePlayer";
import { btnDangerOutline, btnDangerText, btnSecondary, btnSmall, cardClass, hintClass, inputClass, labelClass } from "@/components/ui/styles";
import { useI18n } from "@/lib/i18n/client";
import { MAX_CARDS, parseClip, type Clip, type Scene } from "@/lib/slides";
import { cleanFiles, clearDraft, loadDraft, putFile, saveDraft, useAssetUrl } from "@/lib/slides-store";

const DEMO_URL = "/slides-demo/clip.json";
const MAX_IMAGE = 5 * 1024 * 1024;
const MAX_AUDIO = 10 * 1024 * 1024;

async function fetchDemo(): Promise<Clip> {
  const res = await fetch(DEMO_URL, { cache: "no-store" });
  const clip = res.ok ? parseClip(await res.json()) : null;
  if (!clip) throw new Error("demo");
  return clip;
}

/** ความยาวเสียง (วินาที) ถอดไฟล์จริง เพราะเสียงที่อัดจากเบราว์เซอร์มักไม่บอกความยาว */
async function audioSeconds(blob: Blob): Promise<number> {
  const ctx = new AudioContext();
  try {
    return (await ctx.decodeAudioData(await blob.arrayBuffer())).duration;
  } finally {
    ctx.close();
  }
}

export default function SlideEditor() {
  const { tr } = useI18n();
  const [clip, setClip] = useState<Clip | null>(null);
  const latest = useRef<Clip | null>(null);
  const [index, setIndex] = useState(0);
  const [saved, setSaved] = useState(true);
  const [error, setError] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  // เปลี่ยนค่าเมื่อคืนค่าตัวอย่าง เพื่อให้ตัวเล่นเริ่มใหม่
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const draft = loadDraft();
        const next = draft ?? (await fetchDemo());
        if (cancelled) return;
        latest.current = next;
        setClip(next);
        if (draft) cleanFiles(draft).catch(() => {});
      } catch {
        if (!cancelled) setLoadFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const patch = useCallback((id: string, changes: Partial<Scene>) => {
    const base = latest.current;
    if (!base) return;
    const next: Clip = { ...base, scenes: base.scenes.map((s) => (s.id === id ? { ...s, ...changes } : s)) };
    latest.current = next;
    setClip(next);
    setSaved(saveDraft(next));
  }, []);

  async function reset() {
    setConfirmReset(false);
    setError("");
    try {
      const demo = await fetchDemo();
      clearDraft();
      latest.current = demo;
      setClip(demo);
      setIndex(0);
      setSaved(true);
      setVersion((v) => v + 1);
      cleanFiles(demo).catch(() => {});
    } catch {
      setError(tr("โหลดคลิปไม่สำเร็จ ลองรีเฟรชหน้า"));
    }
  }

  if (loadFailed) return <p role="alert">{tr("โหลดคลิปไม่สำเร็จ ลองรีเฟรชหน้า")}</p>;
  if (!clip) return <p>{tr("กำลังโหลด…")}</p>;
  const scene = clip.scenes[index];
  const typeName = { title: tr("หัวเรื่อง"), screen: tr("รูปหน้าจอ"), cards: tr("การ์ดข้อมูล") };

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      <div className="xl:sticky xl:top-4">
        <SlidePlayer key={version} clip={clip} index={index} onIndex={setIndex} />
      </div>

      <div className={`${cardClass} p-5`}>
        <div className="flex flex-wrap gap-2" role="group" aria-label={tr("เลือกฉากที่จะแก้")}>
          {clip.scenes.map((s, i) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={i === index}
              onClick={() => setIndex(i)}
              className={`${btnSmall} ${i === index ? "!border-navy !bg-brand !text-white" : ""}`}
            >
              {i + 1}. {typeName[s.type]}
            </button>
          ))}
        </div>
        <p role="status" className={hintClass}>
          {saved ? tr("บันทึกอัตโนมัติในเบราว์เซอร์นี้") : tr("บันทึกไม่สำเร็จ ที่เก็บของเบราว์เซอร์อาจเต็ม")}
        </p>
        {error ? (
          <p role="alert" className="mt-2 rounded-md border border-red-strong/50 p-3 text-sm text-red-strong">
            {error}
          </p>
        ) : null}

        <SceneForm key={`${version}-${scene.id}`} scene={scene} patch={patch} onError={setError} />

        <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-4">
          {confirmReset ? (
            <>
              <button type="button" className={btnDangerOutline} onClick={reset}>
                {tr("ยืนยัน: ลบที่แก้ไว้ทั้งหมด")}
              </button>
              <button type="button" className={btnSecondary} onClick={() => setConfirmReset(false)}>
                {tr("ยกเลิก")}
              </button>
            </>
          ) : (
            <button type="button" className={btnDangerText} onClick={() => setConfirmReset(true)}>
              {tr("คืนค่าทั้งคลิปเป็นแบบเดิม")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

type FormProps = {
  scene: Scene;
  patch: (id: string, changes: Partial<Scene>) => void;
  onError: (message: string) => void;
};

function SceneForm({ scene, patch, onError }: FormProps) {
  const { tr } = useI18n();
  const imageUrl = useAssetUrl(scene.image);
  const audioUrl = useAssetUrl(scene.audio);
  const [recording, setRecording] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const id = scene.id;
  const subLabel = { title: tr("ข้อความรอง"), screen: tr("เลขขั้นตอน (เว้นว่างได้)"), cards: tr("หมายเหตุใต้การ์ด") };

  // ออกจากฉากระหว่างอัด: หยุดไมค์ (เสียงที่อัดแล้วจะถูกบันทึกให้ฉากเดิม)
  useEffect(() => () => {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }, []);

  async function applyImage(file: File) {
    onError("");
    if (!file.type.startsWith("image/") || file.size > MAX_IMAGE) return onError(tr("ใช้ได้เฉพาะไฟล์รูปขนาดไม่เกิน 5 MB"));
    try {
      await createImageBitmap(file).then((b) => b.close());
      patch(id, { image: await putFile(file) });
    } catch {
      onError(tr("เปิดรูปนี้ไม่ได้ ลองใช้ไฟล์ JPG หรือ PNG"));
    }
  }

  async function applyAudio(blob: Blob) {
    onError("");
    if (blob.size > MAX_AUDIO) return onError(tr("ใช้ได้เฉพาะไฟล์เสียงขนาดไม่เกิน 10 MB"));
    try {
      const audioSec = Math.round((await audioSeconds(blob)) * 100) / 100;
      patch(id, { audio: await putFile(blob), audioSec });
    } catch {
      onError(tr("เปิดไฟล์เสียงนี้ไม่ได้ ลองใช้ MP3"));
    }
  }

  async function record() {
    onError("");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return onError(tr("ใช้ไมโครโฟนไม่ได้ ตรวจว่าเสียบไมค์และอนุญาตให้เว็บใช้ไมค์แล้ว"));
    }
    const chunks: Blob[] = [];
    const r = new MediaRecorder(stream);
    r.ondataavailable = (e) => chunks.push(e.data);
    r.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      setRecording(false);
      applyAudio(new Blob(chunks, { type: r.mimeType }));
    };
    r.start();
    recorder.current = r;
    setRecording(true);
  }

  const text = (key: "heading" | "sub", label: string) => (
    <div className="mt-4">
      <label className={labelClass} htmlFor={`${id}-${key}`}>
        {label}
      </label>
      <input id={`${id}-${key}`} className={inputClass} maxLength={120} value={scene[key]} onChange={(e) => patch(id, { [key]: e.target.value })} />
    </div>
  );

  return (
    <div>
      {text("heading", tr("หัวข้อ"))}
      {text("sub", subLabel[scene.type])}

      {scene.type === "screen" ? (
        <fieldset className="mt-5">
          <legend className={labelClass}>{tr("รูปหน้าจอและกรอบเน้น")}</legend>
          <label className={`${btnSecondary} mb-3 cursor-pointer focus-within:outline-3 focus-within:outline-peri-strong`}>
            {tr("เปลี่ยนรูป")}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) applyImage(file);
              }}
            />
          </label>
          {imageUrl ? (
            <HighlightPicker imageUrl={imageUrl} highlights={scene.highlights} onChange={(highlights) => patch(id, { highlights })} />
          ) : null}
        </fieldset>
      ) : null}

      {scene.type === "cards" ? (
        <fieldset className="mt-5">
          <legend className={labelClass}>{tr("การ์ดข้อมูล")}</legend>
          <ul className="space-y-2">
            {scene.cards.map((card, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2">
                {(["title", "value"] as const).map((key) => (
                  <input
                    key={key}
                    className={`${inputClass} min-w-0 flex-1 basis-32`}
                    aria-label={key === "title" ? tr("ชื่อการ์ดที่ {n}", { n: i + 1 }) : tr("ค่าของการ์ดที่ {n}", { n: i + 1 })}
                    maxLength={40}
                    value={card[key]}
                    onChange={(e) =>
                      patch(id, { cards: scene.cards.map((c, j) => (j === i ? { ...c, [key]: e.target.value } : c)) })
                    }
                  />
                ))}
                <button type="button" className={btnDangerText} onClick={() => patch(id, { cards: scene.cards.filter((_, j) => j !== i) })}>
                  {tr("ลบ")}
                </button>
              </li>
            ))}
          </ul>
          {scene.cards.length < MAX_CARDS ? (
            <button type="button" className={`${btnSmall} mt-2`} onClick={() => patch(id, { cards: [...scene.cards, { title: "", value: "" }] })}>
              {tr("เพิ่มการ์ด")}
            </button>
          ) : null}
        </fieldset>
      ) : null}

      <div className="mt-5">
        <label className={labelClass} htmlFor={`${id}-subtitles`}>
          {tr("ซับไตเติล (บรรทัดละหนึ่งประโยค)")}
        </label>
        <textarea
          id={`${id}-subtitles`}
          className={inputClass}
          rows={4}
          maxLength={600}
          value={scene.subtitles}
          onChange={(e) => patch(id, { subtitles: e.target.value })}
        />
      </div>

      <fieldset className="mt-5">
        <legend className={labelClass}>{tr("เสียงพากย์")}</legend>
        {audioUrl ? <audio controls src={audioUrl} className="w-full" /> : <p className={hintClass}>{tr("ฉากนี้ไม่มีเสียง")}</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          {recording ? (
            <button type="button" className={btnDangerOutline} onClick={() => recorder.current?.stop()}>
              ● {tr("หยุดอัดและใช้เสียงนี้")}
            </button>
          ) : (
            <button type="button" className={btnSecondary} onClick={record}>
              {tr("อัดเสียงใหม่")}
            </button>
          )}
          <label className={`${btnSecondary} cursor-pointer focus-within:outline-3 focus-within:outline-peri-strong`}>
            {tr("อัปโหลดเสียง")}
            <input
              type="file"
              accept="audio/*"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) applyAudio(file);
              }}
            />
          </label>
          {scene.audio ? (
            <button type="button" className={btnDangerText} onClick={() => patch(id, { audio: "", audioSec: 0 })}>
              {tr("เอาเสียงออก")}
            </button>
          ) : null}
        </div>
        <p className={hintClass}>{tr("ถ้าแก้คำในซับ ให้อัดเสียงใหม่ด้วย เสียงเดิมจะไม่เปลี่ยนตาม")}</p>
      </fieldset>
    </div>
  );
}
