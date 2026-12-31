"use client";

// แถบบันทึกเหนือหน้าแก้คลิป: ส่งฉบับที่แก้เข้าหัวข้อ และเตือนเมื่อมีคนอื่นบันทึกไปก่อน
import Link from "next/link";
import { useEffect, useEffectEvent, useState } from "react";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import { btnAccent, btnSmall, cardClass } from "@/components/ui/styles";
import type { Clip3DApi } from "@/lib/clip3d";
import { clipFiles, gunzip } from "@/lib/clip-file";
import { uploadClip } from "@/lib/clip-upload";
import { CACHEABLE_GZ, CLIP_BUCKET, type ClipRow } from "@/lib/clips";
import { formatDateTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";

/** ฉบับล่าสุดในระบบ: เวอร์ชัน ใครบันทึก เมื่อไร */
export type Latest = { clip: ClipRow; version: string; by: string | null; at: string | null };
export type Topic = { id: string; live: boolean };

type Props = {
  topic: Topic;
  latest: Latest;
  api: Clip3DApi | null;
  doc: () => Document | null | undefined;
  locked: boolean;
  onBusy: (busy: boolean) => void;
  /** ค่าในคลิปถูกแทนทั้งชุด ให้ช่องกรอกอ่านใหม่ */
  onReplaced: () => void;
};

// จำว่างานแก้ในเบราว์เซอร์นี้ต่อมาจากเวอร์ชันไหน
const seenKey = (id: string) => `freshy-quest:clip:${id}:version`;
const getSeen = (id: string) => {
  try {
    return localStorage.getItem(seenKey(id)) ?? "";
  } catch {
    return "";
  }
};
const setSeen = (id: string, version: string) => {
  try {
    localStorage.setItem(seenKey(id), version);
  } catch {
    // เบราว์เซอร์ไม่ให้จำ: ครั้งหน้าจะถามเรื่องฉบับล่าสุดอีกครั้ง
  }
};

export default function SaveBar({ topic, latest: initial, api, doc, locked, onBusy, onReplaced }: Props) {
  const { tr, lang } = useI18n();
  const [latest, setLatest] = useState(initial);
  const [base, setBase] = useState(initial.version);
  const [asking, setAsking] = useState(false);
  const [step, setStep] = useState("");
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const [clash, setClash] = useState(false); // มีคนอื่นบันทึกหลังจากที่คนนี้เริ่มแก้
  const id = latest.clip.id;
  const working = !!step;
  const who = latest.by ?? tr("คนอื่น");

  async function work(first: string, job: () => Promise<string>) {
    onBusy(true);
    setNote(null);
    setStep(first);
    try {
      const text = await job();
      setNote(text ? { text, bad: false } : null);
    } catch (e) {
      setNote({ text: (e instanceof Error && e.message) || tr("ทำรายการไม่สำเร็จ ลองอีกครั้ง"), bad: true });
    }
    setStep("");
    onBusy(false);
  }

  function keep(version: string) {
    setBase(version);
    setSeen(id, version);
    setClash(false);
  }

  const save = () =>
    work(tr("กำลังเตรียมคลิป…"), async () => {
      const page = doc();
      if (!api || !page) throw new Error();
      // ตรวจก่อนอัปโหลด จะได้ไม่ต้องส่งไฟล์ 8 MB ทิ้ง
      const now: Latest | null = await fetch(`/api/admin/clips/${id}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null));
      if (now && now.version !== base) {
        setLatest(now);
        setClash(true);
        return "";
      }
      const files = await clipFiles(api, page);
      const up = await uploadClip(id, files, (mb) => setStep(tr("กำลังอัปโหลด {mb} MB อย่าเพิ่งปิดหน้านี้…", { mb })));
      const res = await fetch(`/api/admin/clips/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: up.version, base, scenes: files.scenes, seconds: files.seconds, cover: up.cover }),
      }).catch(() => null);
      const json = await res?.json().catch(() => null);
      if (!res?.ok) {
        await up.undo();
        if (json?.conflict) {
          setLatest(json);
          setClash(true);
          return "";
        }
        throw new Error(json?.error);
      }
      setLatest(json);
      keep(up.version);
      if (files.html.size > CACHEABLE_GZ) return tr("บันทึกแล้ว แต่ไฟล์ใหญ่กว่า 10 MB จะใช้โควตาฟรีเร็วขึ้น ถ้าทำได้ให้ใช้รูปที่เล็กลง");
      return topic.live ? tr("บันทึกแล้ว นักศึกษาเห็นฉบับนี้ทันที") : tr("บันทึกแล้ว กลับไปหน้าหัวข้อเพื่อเผยแพร่ได้เลย");
    });

  const loadLatest = () =>
    work(tr("กำลังเปิดฉบับล่าสุด…"), async () => {
      if (!api || !latest.clip.project_path) throw new Error();
      const file = await createClient().storage.from(CLIP_BUCKET).download(latest.clip.project_path);
      if (file.error) throw new Error(tr("โหลดฉบับล่าสุดไม่สำเร็จ ลองอีกครั้ง"));
      await api.openProject(new File([await gunzip(file.data)], "project.json", { type: "application/json" }));
      keep(latest.version);
      onReplaced();
      return tr("เปิดฉบับล่าสุดแล้ว แก้ต่อได้เลย");
    });

  // เปิดหน้า: ถ้าเบราว์เซอร์นี้ไม่มีงานแก้ค้าง ให้ดึงฉบับล่าสุดมาเอง ถ้ามีงานค้างจากฉบับเก่าให้คนเลือก
  const opened = useEffectEvent((ready: Clip3DApi) => {
    const seen = getSeen(id);
    if (!latest.version || seen === latest.version) return;
    if (ready.scenes().some((s) => s.edited) || ready.pictures().some((p) => p.changed)) {
      setBase(seen);
      setClash(true);
    } else loadLatest();
  });
  useEffect(() => {
    if (!api) return;
    const later = setTimeout(() => opened(api));
    return () => clearTimeout(later);
  }, [api]);

  return (
    <section aria-label={tr("บันทึกคลิป")} className={`${cardClass} mb-4 p-4 sm:mb-6 sm:px-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 flex-1 basis-60 text-ink">
          <span className="font-semibold">
            {latest.at ? tr("บันทึกล่าสุด {time} โดย {name}", { time: formatDateTime(latest.at, lang), name: who }) : tr("ยังไม่เคยบันทึกคลิปนี้")}
          </span>
          <span className="block text-sm text-muted">
            {topic.live && !latest.at ? tr("นักศึกษายังเห็นของเดิม จนกว่าจะกดบันทึกคลิป") : topic.live ? tr("หัวข้อนี้เผยแพร่อยู่ กดบันทึกแล้วนักศึกษาเห็นทันที") : tr("นักศึกษายังไม่เห็น จนกว่าจะเผยแพร่หัวข้อ")}
          </span>
        </p>
        <button type="button" className={btnAccent} disabled={!api || locked || working || clash} onClick={() => (topic.live ? setAsking(true) : save())}>
          {tr("บันทึกคลิป")}
        </button>
      </div>
      {clash && !step ? (
        <div role="alert" className="mt-3 rounded-md border-[1.5px] border-orange-strong p-3 text-sm text-ink">
          <p className="font-semibold">{tr("{name} บันทึกคลิปนี้ไปเมื่อ {time} หลังจากที่คุณเริ่มแก้", { name: who, time: formatDateTime(latest.at, lang) })}</p>
          <p className="mt-1">{tr("เลือกใช้ฉบับเดียว อีกฉบับจะหาย ถ้าไม่แน่ใจ ให้คุยกันก่อน หรือดาวน์โหลดไฟล์งานของคุณเก็บไว้ในแท็บ “ดาวน์โหลด”")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={btnSmall} disabled={!api || locked || working} onClick={loadLatest}>
              {tr("ใช้ฉบับของ {name}", { name: who })}
            </button>
            <button
              type="button"
              className={btnSmall}
              onClick={() => {
                keep(latest.version);
                setNote({ text: tr("เก็บฉบับของคุณไว้แล้ว กด “บันทึกคลิป” เพื่อใช้แทนฉบับล่าสุด"), bad: false });
              }}
            >
              {tr("ใช้ฉบับของฉันแทน")}
            </button>
          </div>
        </div>
      ) : null}
      <div role="status">
        {step ? <p className="mt-3 text-sm font-medium text-navy">{step}</p> : null}
        {note && !step ? (
          <p className={`mt-3 text-sm ${note.bad ? "text-red-strong" : "text-teal-strong"}`}>
            {note.text}{" "}
            {!note.bad && !topic.live && latest.version === base && latest.at ? (
              <Link href={`/admin/media/${topic.id}`} className="font-semibold underline underline-offset-4">
                {tr("ไปหน้าหัวข้อ")}
              </Link>
            ) : null}
          </p>
        ) : null}
      </div>
      <ConfirmDialog
        open={asking}
        title={tr("บันทึกคลิปนี้?")}
        message={tr("นักศึกษาจะเห็นทันที ตรวจก่อนว่าข้อมูลถูกต้อง และในรูปไม่มีชื่อ อีเมล รหัส หรือ QR Code ของคนจริง")}
        confirmLabel={tr("บันทึกคลิป")}
        onConfirm={() => {
          setAsking(false);
          save();
        }}
        onCancel={() => setAsking(false)}
      />
    </section>
  );
}
