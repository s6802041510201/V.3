"use client";

// ส่วน "คลิป .html" ของฟอร์มหัวข้อ (ส่วน "วิดีโอ .mp4" อยู่ถัดไปใน MediaForm)
// ทุกทางเลือกบันทึกหัวข้อแล้วพาเข้าหน้าแก้คลิปให้เลย นักศึกษายังเห็นของเดิมจนกว่าจะกด "บันทึกคลิป"
import { useId, useState } from "react";
import { badgeClass, btnAccent, btnDangerText, btnSecondary, btnSmall, hintClass } from "@/components/ui/styles";
import { clipFiles, gzip, isClipHtml, newId, toSourceHtml, tryClip } from "@/lib/clip-file";
import { uploadClip, uploadSource } from "@/lib/clip-upload";
import { type ClipRow, MAX_CLIP_HTML } from "@/lib/clips";
import { formatDuration } from "@/lib/format";
import { useI18n } from "@/lib/i18n/client";
import { publicUrl } from "@/lib/storage";

/** กรอบของไฟล์หนึ่งแบบ (.html หรือ .mp4) ป้าย "ใช้แสดงอยู่" ขึ้นที่แบบที่นักศึกษาเห็น */
export function FilePanel({ title, tag, active, children }: { title: string; tag: string; active: boolean; children: React.ReactNode }) {
  const { tr } = useI18n();
  return (
    <section aria-label={title} className={`rounded-lg border-[1.5px] bg-canvas p-5 ${active ? "border-teal-strong" : "border-edge"}`}>
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line pb-3">
        <h3 className="text-lg font-semibold text-ink">{title}</h3>
        <span className="text-sm text-muted">{tag}</span>
        {active ? <span className={`${badgeClass} ml-auto bg-teal/10 text-teal-strong`}>{tr("ใช้แสดงอยู่")}</span> : null}
      </div>
      {children}
    </section>
  );
}

type Props = {
  clip: ClipRow | null;
  /** คลิปที่ยังไม่ได้อยู่ในหัวข้อไหน */
  unused: ClipRow[];
  cover: string;
  title: string;
  slug: string;
  /** หัวข้อนี้มีวิดีโอ .mp4 อยู่ด้วย */
  mp4: boolean;
  /** หัวข้อที่เผยแพร่อยู่และไม่มี MP4 สำรอง: คลิปที่ใส่แทนต้องพร้อมให้ดูทันที */
  mustBeReady: boolean;
  busy: boolean;
  /** ใส่คลิปแล้วบันทึกหัวข้อและไปหน้าแก้คลิป */
  onUse: (clip: ClipRow, cover: string | null) => void;
  onEdit: () => void;
  onRemove: () => void;
};

export default function ClipField({ clip, unused, cover, title, slug, mp4, mustBeReady, busy, onUse, onEdit, onRemove }: Props) {
  const { tr } = useI18n();
  const inputId = useId();
  const [step, setStep] = useState("");
  const [error, setError] = useState("");
  const locked = !!step || busy;
  const name = title.trim().slice(0, 120) || tr("คลิปใหม่");
  const isIcit = /icit/i.test(`${slug} ${title}`);
  const others = unused.filter((c) => !c.builtin); // คลิป ICIT ที่มากับเว็บอยู่ในปุ่มหลักแล้ว

  async function create(body: object): Promise<ClipRow> {
    const res = await fetch("/api/admin/clips", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const json = await res?.json().catch(() => null);
    if (!res?.ok || !json?.clip) throw new Error(json?.error || tr("เพิ่มคลิปไม่สำเร็จ ลองอีกครั้ง"));
    return json.clip;
  }

  async function run(first: string, job: () => Promise<void>) {
    setError("");
    setStep(first);
    try {
      await job();
    } catch (e) {
      setError((e instanceof Error && e.message) || tr("เพิ่มคลิปไม่สำเร็จ ลองอีกครั้ง"));
    }
    setStep("");
  }

  const start = () => run(tr("กำลังเตรียมคลิป…"), async () => onUse(await create({ template: true, title: name }), null));

  function upload(file: File) {
    run(tr("กำลังตรวจไฟล์…"), async () => {
      if (/\.mp4$/i.test(file.name)) throw new Error(tr("ส่วนนี้รับเฉพาะไฟล์ .html ถ้าเป็นไฟล์ .mp4 ให้อัปโหลดในส่วน “วิดีโอ .mp4” ด้านล่าง"));
      if (file.size > MAX_CLIP_HTML) throw new Error(tr("ไฟล์ใหญ่เกิน 40 MB ลดขนาดรูปหรือเสียงในคลิปก่อน"));
      const html = await file.text();
      if (!isClipHtml(html)) throw new Error(tr("ไฟล์นี้ไม่ได้ทำจากโครงของคลิป ICIT ช่องกรอกจึงแก้ไม่ได้ ใช้ไฟล์ที่ดาวน์โหลดจากหน้าแก้ไขคลิปของเว็บนี้"));
      const id = newId();
      const source = toSourceHtml(html, id);
      const ready = mustBeReady;
      const info = await tryClip(source, async (api, page) => ({ files: ready ? await clipFiles(api, page) : null, scenes: api.scenes().length, seconds: Math.round(api.total()) }));
      if (!info) throw new Error(tr("เปิดคลิปในไฟล์นี้ไม่ได้ ลองเปิดไฟล์ในเบราว์เซอร์ดูก่อนว่าเล่นได้ไหม"));
      const packed = await gzip(source);
      const onSize = (mb: string) => setStep(tr("กำลังอัปโหลด {mb} MB อย่าเพิ่งปิดหน้านี้…", { mb }));
      const up = info.files ? await uploadClip(id, info.files, onSize, packed) : await uploadSource(id, packed, onSize);
      try {
        onUse(await create({ id, title: name, version: up.version, scenes: info.scenes, seconds: info.seconds }), up.cover);
      } catch (e) {
        await up.undo();
        throw e;
      }
    });
  }

  const picker = (label: string, className: string) => (
    <>
      <input
        id={inputId}
        type="file"
        accept=".html,.htm,text/html"
        disabled={locked}
        className="peer sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) upload(file);
        }}
      />
      <label htmlFor={inputId} className={`${className} cursor-pointer peer-focus-visible:ring-2 peer-focus-visible:ring-peri-strong ${locked ? "pointer-events-none opacity-60" : ""}`}>
        {label}
      </label>
    </>
  );

  return (
    <FilePanel title={tr("คลิป .html")} tag={tr("แก้คำและรูปในเว็บได้")} active={!!clip?.published_path}>
      {clip ? (
        <>
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex aspect-video w-36 shrink-0 items-center justify-center overflow-hidden rounded-md bg-[#1f2b5c] text-white">
              {cover ? (
                // eslint-disable-next-line @next/next/no-img-element -- ภาพจาก Storage ภายนอก ไม่ต้องผ่าน next/image
                <img src={publicUrl(cover)} alt="" className="size-full object-cover" />
              ) : (
                <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M7 4l13 8-13 8z" />
                </svg>
              )}
            </span>
            <span className="min-w-0 flex-1 basis-48">
              <span className="block font-semibold text-ink">{tr("{n} ฉาก · {time} นาที", { n: clip.scenes, time: formatDuration(clip.duration_sec) })}</span>
              {clip.published_path ? (
                <span className="block text-sm text-muted">{tr("บันทึกคลิปแล้ว")}</span>
              ) : (
                <span className="block text-sm font-medium text-orange-strong">{tr("ยังไม่ได้บันทึกคลิป กด “แก้ไขคลิป” แล้วกด “บันทึกคลิป” 1 ครั้ง")}</span>
              )}
            </span>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" className={btnAccent} disabled={locked} onClick={onEdit}>
              {tr("แก้ไขคลิป")}
            </button>
            {picker(tr("เปลี่ยนไฟล์ .html"), btnSecondary)}
            <button type="button" className={btnDangerText} disabled={locked} onClick={onRemove}>
              {tr("นำคลิป .html ออก")}
            </button>
          </div>
          {mustBeReady && clip.published_path ? <p className={hintClass}>{tr("หัวข้อนี้เผยแพร่อยู่ เมื่อเปลี่ยนไฟล์ .html นักศึกษาจะเห็นคลิปใหม่ทันที")}</p> : null}
        </>
      ) : (
        <>
          <p className="text-sm text-muted">
            {isIcit ? tr("ยังไม่มีไฟล์ .html ใช้คลิป ICIT 34 ฉากที่มีให้แล้ว หรืออัปโหลดไฟล์ของคุณ") : tr("ยังไม่มีไฟล์ .html ใช้คลิป ICIT เป็นต้นแบบแล้วแก้เป็นเรื่องของหัวข้อนี้ หรืออัปโหลดไฟล์ของคุณ")}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" className={btnAccent} disabled={locked} onClick={start}>
              {isIcit ? tr("ใช้และแก้ไขคลิป ICIT") : tr("สร้างจากคลิปต้นแบบ")}
            </button>
            {picker(tr("อัปโหลดไฟล์ .html"), btnSecondary)}
          </div>
          <p className={hintClass}>
            {mp4 ? tr("วิดีโอ .mp4 เดิมยังแสดงอยู่ จนกว่าจะกด “บันทึกคลิป” ในหน้าแก้ไขคลิป") : tr("ใช้ไฟล์ที่ดาวน์โหลดจากหน้าแก้ไขคลิปของเว็บนี้ และมาจากคนที่ไว้ใจเท่านั้น")}
          </p>
        </>
      )}

      {!clip && others.length ? (
        <details className="mt-3 text-sm">
          <summary className="min-h-10 cursor-pointer py-2 font-medium text-navy">{tr("เลือกจากคลิปที่เคยอัปโหลดไว้ ({n})", { n: others.length })}</summary>
          <ul className="divide-y divide-line rounded-md border border-line bg-surface">
            {others.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span className="min-w-0 break-words text-ink">{c.title}</span>
                <button type="button" className={btnSmall} disabled={locked} aria-label={tr("ใช้คลิป {title}", { title: c.title })} onClick={() => onUse(c, null)}>
                  {tr("ใช้คลิปนี้")}
                </button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <div role="status">{step ? <p className="mt-3 text-sm font-medium text-navy">{step}</p> : null}</div>
      {error ? (
        <p role="alert" className="mt-3 rounded-lg bg-red/10 px-3 py-2 text-sm text-red-strong">
          {error}
        </p>
      ) : null}
    </FilePanel>
  );
}
