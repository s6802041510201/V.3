"use client";

// รายการคลิปแอนิเมชัน + ฟอร์มเพิ่มคลิปใหม่ + ลบคลิป (Admin เท่านั้น)
// เพิ่มคลิป = เลือกไฟล์ .html (สร้างจากแม่แบบ Prompt_Master) -> ตรวจในเครื่อง -> อัปโหลดเข้าบัคเก็ต animation-clips -> บันทึกรายการ
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/admin/ToastProvider";
import {
  badgeClass,
  btnDangerOutline,
  btnPrimary,
  btnSecondary,
  cardClass,
  hintClass,
  inputClass,
  labelClass,
} from "@/components/ui/styles";
import { buildClipPath, inspectClipHtml } from "@/lib/animation-clips";
import { BUILTIN_CLIP, CLIP_BUCKET, MAX_CLIP_BYTES, SLUG_RE, suggestSlug } from "@/lib/animation-config";
import { createClient } from "@/lib/supabase/client";
import { formatMB } from "@/lib/storage";

import { useI18n } from "@/lib/i18n/client";
import { tx } from "@/lib/i18n/tr";
export type ClipCard = {
  slug: string;
  title: string;
  size: number | null;
  builtin: boolean;
  editedShots: number;
  editedAt: string | null;
};

const STEPS = [
  { n: 1, title: tx("เลือกคลิป"), text: tx("กด “เปิดแก้ไข” ที่คลิปที่ต้องการ หรือเพิ่มคลิปใหม่ด้านล่าง") },
  { n: 2, title: tx("แก้โค้ดและบันทึก"), text: tx("แก้ฉากทีละช็อต ดูผลทันที แล้วกดบันทึก (ไม่แก้ก็ข้ามได้)") },
  { n: 3, title: tx("ส่งออกเป็น MP4"), text: tx("ระบบสร้างวิดีโอ 720p ขนาดไม่เกิน 50 MB ในเบราว์เซอร์ของคุณ") },
  { n: 4, title: tx("อัปโหลดเข้าคลังสื่อ"), text: tx("แล้วไปเลือกไฟล์ที่หน้าแก้ไขสื่อ เพื่อให้นักศึกษาดูได้") },
];

export default function ClipLibrary({
  clips,
  existingSlugs,
  missingTable,
  loadFailed,
}: {
  clips: ClipCard[];
  existingSlugs: string[];
  missingTable: boolean;
  loadFailed: boolean;
}) {
  const { tr } = useI18n();
  const router = useRouter();
  const { toast } = useToast();

  // ---- เพิ่มคลิปใหม่ ----
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [inputKey, setInputKey] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [query, setQuery] = useState("");
  const [checking, setChecking] = useState(false);

  const slugTaken = existingSlugs.includes(slug);
  const slugOk = SLUG_RE.test(slug) && slug.length <= 60 && slug !== BUILTIN_CLIP.slug && !slugTaken;

  async function onPickFile(f: File | null) {
    setError(null);
    setFileError(null);
    setFile(null);
    if (!f) return;
    if (!/\.html?$/i.test(f.name)) return setFileError(tr("เลือกได้เฉพาะไฟล์ .html"));
    if (f.size > MAX_CLIP_BYTES) return setFileError(tr("ไฟล์ใหญ่ {v1} เกิน {v2} ที่ระบบรับได้", { v1: formatMB(f.size), v2: formatMB(MAX_CLIP_BYTES) }));
    // ตรวจเนื้อไฟล์ในเครื่องก่อนอัปโหลด: ต้องเป็นคลิปจากแม่แบบเดียวกัน
    setChecking(true);
    const text = await f.text();
    setChecking(false);
    const problem = inspectClipHtml(text);
    if (problem) return setFileError(problem);
    setFile(f);
    if (!slugTouched) setSlug(suggestSlug(f.name));
    if (!title) setTitle(f.name.replace(/\.html?$/i, "").replace(/[_-]+/g, " ").trim());
  }

  function clearFile() {
    setFile(null);
    setFileError(null);
    setError(null);
    setInputKey((k) => k + 1);
  }

  const q = query.trim().toLowerCase();
  const shown = q ? clips.filter((c) => c.title.toLowerCase().includes(q) || c.slug.includes(q)) : clips;

  const missing: string[] = [];
  if (!file) missing.push(tr("เลือกไฟล์คลิป"));
  if (!title.trim()) missing.push(tr("กรอกชื่อคลิป"));
  if (!slugOk) missing.push(slugTaken ? tr("เปลี่ยน Slug (ซ้ำกับคลิปอื่น)") : tr("กรอก Slug ให้ถูกรูปแบบ"));

  async function addClip() {
    if (!file || busy) return;
    if (!title.trim()) return setError(tr("กรุณากรอกชื่อคลิป"));
    if (!slugOk)
      return setError(
        slugTaken
          ? tr("มีคลิปที่ใช้ Slug นี้แล้ว กรุณาตั้ง Slug ใหม่")
          : tr("Slug ใช้ได้เฉพาะตัวอักษรอังกฤษพิมพ์เล็ก ตัวเลข และ - เช่น ep02-account (ห้ามใช้ icit-ep01)"),
      );
    setError(null);
    setBusy(true);
    const supabase = createClient();
    const path = buildClipPath();
    let uploaded = false;
    try {
      const up = await supabase.storage.from(CLIP_BUCKET).upload(path, file, { contentType: "text/html", upsert: false });
      if (up.error) throw new Error(tr("อัปโหลดไฟล์ไม่สำเร็จ ตรวจว่ารันไฟล์ animation_clips.sql แล้ว และล็อกอินเป็น Admin"));
      uploaded = true;
      const res = await fetch("/api/admin/animation/clips", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug, title: title.trim(), htmlPath: path, fileSize: file.size }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(data?.error ?? tr("เพิ่มคลิปไม่สำเร็จ กรุณาลองอีกครั้ง"));
      toast(tr("เพิ่มคลิปแล้ว กด “เปิดแก้ไข” ที่การ์ดของคลิปได้เลย"));
      setFile(null);
      setTitle("");
      setSlug("");
      setSlugTouched(false);
      setInputKey((k) => k + 1);
      router.refresh();
    } catch (e) {
      // บันทึกรายการไม่สำเร็จ: เก็บกวาดไฟล์ที่เพิ่งอัปโหลด ไม่ให้ตกค้างในบัคเก็ต
      if (uploaded) await supabase.storage.from(CLIP_BUCKET).remove([path]);
      setError(e instanceof Error ? e.message : tr("เพิ่มคลิปไม่สำเร็จ กรุณาลองอีกครั้ง"));
    } finally {
      setBusy(false);
    }
  }

  // ---- ลบคลิป ----
  const [confirming, setConfirming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  async function deleteClip(target: string) {
    setDeleting(target);
    try {
      const res = await fetch("/api/admin/animation/clips", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug: target }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(data?.error ?? tr("ลบไม่สำเร็จ กรุณาลองอีกครั้ง"));
      toast(tr("ลบคลิปแล้ว"));
      setConfirming(null);
      router.refresh();
    } catch (e) {
      toast(e instanceof Error ? e.message : tr("ลบไม่สำเร็จ กรุณาลองอีกครั้ง"), "error");
    } finally {
      setDeleting(null);
    }
  }

  return (
    <div className="space-y-12">
      <section aria-labelledby="clip-how" className={`${cardClass} overflow-hidden`}>
        <div className="card-head px-5 py-4 sm:px-6">
          <h2 id="clip-how" className="text-xl">
            {tr("วิธีใช้งาน")}
          </h2>
          <p className="mt-1 text-sm text-muted">{tr("ทำตามลำดับ 4 ขั้นตอนนี้")}</p>
        </div>
        <ol className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6 lg:grid-cols-4">
          {STEPS.map((s) => (
            <li key={s.n} className="flex gap-3 rounded-lg border border-line p-4">
              <span
                aria-hidden="true"
                className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-white"
              >
                {s.n}
              </span>
              <div>
                <p className="font-semibold">{tr(s.title)}</p>
                <p className="mt-1 text-sm text-muted">{tr(s.text)}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="clip-list" className={`${cardClass} overflow-hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-3 card-head px-5 py-4 sm:px-6">
          <div>
            <h2 id="clip-list" className="text-xl">
              {tr("คลิปทั้งหมด ({length})", { length: clips.length })}
            </h2>
            <p className="mt-1 text-sm text-muted">{tr("กด “เปิดแก้ไข” ที่คลิปที่ต้องการ")}</p>
          </div>
          {clips.length > 5 ? (
            <div className="w-full sm:w-72">
              <label htmlFor="clip-search" className="sr-only">
                {tr("ค้นหาคลิป")}
              </label>
              <input
                id="clip-search"
                type="search"
                className={inputClass}
                placeholder={tr("ค้นหาชื่อหรือ Slug")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          ) : null}
        </div>

        {loadFailed ? (
          <p role="alert" className="m-5 rounded-lg bg-red/10 px-3 py-2 text-sm text-red-strong sm:mx-6">
            {tr("โหลดรายการคลิปไม่สำเร็จ ตรวจการเชื่อมต่อ Supabase แล้วรีเฟรชหน้านี้ (ตอนนี้แสดงเฉพาะคลิปตัวอย่างของระบบ)")}
          </p>
        ) : null}

        {/* คลิปเยอะให้เลื่อนดูในกรอบนี้ (สูงสุดราว 5 รายการ) */}
        <ul className="max-h-[30rem] divide-y divide-line overflow-y-auto" aria-label={tr("รายการคลิป")}>
          {shown.map((c) => (
            <li key={c.slug} className="p-5 sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <div className="min-w-0 flex-1 basis-80">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h3 className="text-base font-semibold leading-snug">{c.title}</h3>
                    {c.builtin ? <span className={`${badgeClass} bg-peri/15 text-navy`}>{tr("ตัวอย่างของระบบ")}</span> : null}
                  </div>
                  {c.builtin ? (
                    <p className="mt-1 text-sm text-muted">
                      {tr("คลิปสำหรับทดลองใช้เครื่องมือ มากับระบบเสมอและลบไม่ได้ เปิดแก้และส่งออกเล่น ๆ ได้ตามสบาย")}
                    </p>
                  ) : null}
                  <p className="mt-1.5 text-sm text-muted">
                    Slug: <span className="text-ink">{c.slug}</span>
                    {c.size ? (
                      <>
                        {tr(" · ไฟล์ ")}<span className="text-ink">{formatMB(c.size)}</span>
                      </>
                    ) : null}
                    {tr(" · โค้ดที่แก้ไว้: ")}
                    <span className="text-ink">
                      {c.editedShots > 0 ? (
                        <>
                          {tr("{editedShots} ช็อต", { editedShots: c.editedShots })}
                          {c.editedAt ? (
                            <span suppressHydrationWarning>{tr(" (แก้ล่าสุด {v1})", { v1: new Date(c.editedAt).toLocaleDateString("th-TH") })}</span>
                          ) : null}
                        </>
                      ) : (
                        tr("ยังไม่มี (ใช้ต้นฉบับ)")
                      )}
                    </span>
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Link href={`/admin/animation/${c.slug}`} className={btnPrimary}>
                    {tr("เปิดแก้ไข")}
                  </Link>
                  {!c.builtin && confirming !== c.slug ? (
                    <button type="button" className={btnSecondary} onClick={() => setConfirming(c.slug)}>
                      {tr("ลบ")}
                    </button>
                  ) : null}
                </div>
              </div>
              {confirming === c.slug ? (
                <div role="alert" className="mt-4 rounded-lg border border-red-strong/40 bg-red/5 p-4 text-sm">
                  <p>
                    {tr("ลบคลิป “{title}” พร้อมไฟล์และโค้ดที่แก้ไว้ทั้งหมด ", { title: c.title })}<strong>{tr("กู้คืนไม่ได้")}</strong>{tr(" (วิดีโอ MP4 ที่อัปโหลดเข้าคลังสื่อไปแล้วไม่ถูกลบ)")}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={btnDangerOutline}
                      disabled={deleting === c.slug}
                      onClick={() => void deleteClip(c.slug)}
                    >
                      {deleting === c.slug ? tr("กำลังลบ…") : tr("ยืนยันลบคลิปนี้")}
                    </button>
                    <button type="button" className={btnSecondary} disabled={deleting === c.slug} onClick={() => setConfirming(null)}>
                      {tr("ยกเลิก")}
                    </button>
                  </div>
                </div>
              ) : null}
            </li>
          ))}
          {shown.length === 0 ? <li className="p-5 text-sm text-muted sm:px-6">{tr("ไม่พบคลิปที่ตรงกับคำค้น")}</li> : null}
        </ul>
        {clips.length > 5 ? (
          <p className="border-t border-line px-5 py-3 text-sm text-muted sm:px-6" aria-live="polite">
            {tr("แสดง {length} จาก {length2} คลิป เลื่อนในกรอบเพื่อดูคลิปอื่น", { length: shown.length, length2: clips.length })}
          </p>
        ) : null}
      </section>

      <section aria-labelledby="clip-add" className={`${cardClass} overflow-hidden`}>
        <div className="card-head px-5 py-4 sm:px-6">
          <h2 id="clip-add" className="text-xl">
            {tr("เพิ่มคลิปใหม่")}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {tr("ใช้กับไฟล์ .html ของคลิปที่สร้างจากแม่แบบเดียวกับ ICIT EP.01 (ที่มีหน้าแก้โค้ดทีละช็อต) จำนวนช็อตและความยาวต่างกันได้ ไฟล์เก็บเป็นส่วนตัว เฉพาะ Admin เปิดได้ นักศึกษาไม่เห็น")}
          </p>
        </div>

        {missingTable ? (
          <p role="alert" className="m-5 rounded-lg bg-red/10 px-3 py-2 text-sm text-red-strong sm:m-6">
            {tr("ยังเพิ่มคลิปไม่ได้ เพราะยังไม่มีตาราง ")}<code>animation_clips</code>{tr(" ใน Supabase กรุณารันไฟล์ ")}
            <code>supabase/patches/animation_clips.sql</code>{tr(" ใน SQL Editor แล้วรีเฟรชหน้านี้")}
          </p>
        ) : (
          <div className="space-y-5 p-5 sm:p-6">
            {/* ขั้น 1: เลือกไฟล์ */}
            <div className="rounded-lg border border-line p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">
                  1
                </span>
                <p className="text-base font-semibold">{tr("เลือกไฟล์คลิป (.html)")}</p>
              </div>

              {file ? (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-teal-strong/50 bg-teal/10 p-4">
                  <p className="min-w-0 text-sm">
                    <span className="font-semibold text-teal-strong">{tr("✓ ไฟล์พร้อมใช้งาน")}</span>
                    <span className="mt-0.5 block break-all text-ink">
                      {file.name} · {formatMB(file.size)}
                    </span>
                  </p>
                  <button type="button" className={btnSecondary} disabled={busy} onClick={clearFile}>
                    {tr("เปลี่ยนไฟล์")}
                  </button>
                </div>
              ) : (
                <label
                  htmlFor="clip-file"
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    if (!busy) void onPickFile(e.dataTransfer.files?.[0] ?? null);
                  }}
                  className={`mt-3 flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed px-4 py-9 text-center transition-colors focus-within:ring-2 focus-within:ring-peri/60 ${
                    dragging ? "border-navy bg-canvas" : "border-line-strong hover:border-navy hover:bg-canvas"
                  }`}
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="size-10 text-navy" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5" />
                    <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
                  </svg>
                  <span className="text-base font-semibold text-ink">{checking ? tr("กำลังตรวจไฟล์…") : tr("คลิกเพื่อเลือกไฟล์ .html")}</span>
                  <span className="text-sm text-muted">{tr("หรือลากไฟล์มาวางในกรอบนี้")}</span>
                  <span className="text-sm text-muted">{tr("ขนาดไม่เกิน 15 MB")}</span>
                  <input
                    key={inputKey}
                    id="clip-file"
                    type="file"
                    accept=".html,.htm,text/html"
                    disabled={busy}
                    onChange={(e) => void onPickFile(e.target.files?.[0] ?? null)}
                    className="sr-only"
                  />
                </label>
              )}
              {fileError ? (
                <p role="alert" className="mt-3 rounded-lg bg-red/10 px-3 py-2 text-sm text-red-strong">
                  {fileError}
                </p>
              ) : null}
            </div>

            {/* ขั้น 2: ตั้งชื่อ */}
            <div className={`rounded-lg border border-line p-4 sm:p-5 ${file ? "" : "opacity-60"}`}>
              <div className="flex items-center gap-3">
                <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">
                  2
                </span>
                <p className="text-base font-semibold">{tr("ตั้งชื่อคลิป")}</p>
              </div>
              {!file ? <p className={hintClass}>{tr("เลือกไฟล์ในขั้นที่ 1 ก่อน ช่องด้านล่างถึงจะกรอกได้")}</p> : null}
              <div className="mt-3 grid gap-4 md:grid-cols-2">
                <div>
                  <label htmlFor="clip-title" className={labelClass}>
                    {tr("ชื่อคลิป (ภาษาไทยหรืออังกฤษก็ได้)")}
                  </label>
                  <input
                    id="clip-title"
                    className={inputClass}
                    value={title}
                    maxLength={120}
                    disabled={busy || !file}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={tr("เช่น ICIT EP.02 การเชื่อมต่อ Wi-Fi")}
                  />
                  <p className={hintClass}>{tr("ชื่อที่แสดงในรายการคลิป แก้ภายหลังไม่ได้ในหน้านี้ จึงตรวจให้ถูกก่อนกดเพิ่ม")}</p>
                </div>
                <div>
                  <label htmlFor="clip-slug" className={labelClass}>
                    {tr("Slug (ชื่อสั้นภาษาอังกฤษ)")}
                  </label>
                  <input
                    id="clip-slug"
                    className={inputClass}
                    value={slug}
                    maxLength={60}
                    disabled={busy || !file}
                    onChange={(e) => {
                      setSlug(e.target.value.toLowerCase());
                      setSlugTouched(true);
                    }}
                    placeholder={tr("เช่น icit-ep02")}
                    aria-invalid={slug !== "" && !slugOk}
                    aria-describedby="clip-slug-hint"
                  />
                  <p id="clip-slug-hint" className={`${hintClass} ${slug !== "" && !slugOk ? "!text-red-strong" : ""}`}>
                    {slug !== "" && slugTaken
                      ? tr("Slug นี้มีคลิปใช้แล้ว กรุณาตั้งชื่ออื่น")
                      : slug !== "" && !slugOk
                        ? tr("ใช้ได้เฉพาะตัวอักษรอังกฤษพิมพ์เล็ก ตัวเลข และ - เช่น icit-ep02 (ห้ามใช้ icit-ep01)")
                        : tr("ตัวอักษรอังกฤษพิมพ์เล็ก ตัวเลข และ - ตั้งแล้วเปลี่ยนไม่ได้ ระบบเดาให้จากชื่อไฟล์ แก้เองได้")}
                  </p>
                </div>
              </div>
            </div>

            {/* ขั้น 3: เพิ่ม */}
            <div className="rounded-lg border border-line p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">
                  3
                </span>
                <p className="text-base font-semibold">{tr("อัปโหลดและเพิ่มคลิป")}</p>
              </div>
              {error ? (
                <p role="alert" className="mt-3 rounded-lg bg-red/10 px-3 py-2 text-sm text-red-strong">
                  {error}
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button type="button" className={btnPrimary} disabled={missing.length > 0 || busy} onClick={() => void addClip()}>
                  {busy ? tr("กำลังอัปโหลด…") : tr("อัปโหลดและเพิ่มคลิป")}
                </button>
                {missing.length > 0 && !busy ? (
                  <p className="text-sm text-muted">{tr("ยังกดไม่ได้ ต้อง: {v1}", { v1: missing.join(" · ") })}</p>
                ) : null}
                {busy ? <p className="text-sm text-muted">{tr("กำลังอัปโหลดไฟล์ อย่าปิดหน้านี้")}</p> : null}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
