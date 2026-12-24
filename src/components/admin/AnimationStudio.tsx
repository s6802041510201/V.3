"use client";

// หน้าแก้คลิปแอนิเมชัน 1 คลิป (Admin เท่านั้น) แบ่งเป็น 3 ขั้นตอนบนหน้าเดียว
//  ขั้น 1  ดูและแก้โค้ดทีละช็อตในหน้าแอนิเมชัน แล้วบันทึกโค้ดที่แก้ลงฐานข้อมูล (ไม่แก้ก็ข้ามได้)
//  ขั้น 2  ส่งออกเป็น MP4 720p (H.264 + AAC) ในเบราว์เซอร์ คุมขนาดไม่ให้เกิน 50 MB
//  ขั้น 3  ตรวจตัวอย่างและขนาด แล้วอัปโหลดเข้าบัคเก็ต media (หรือดาวน์โหลดเก็บไว้)
// ความปลอดภัย: ไฟล์คลิปอยู่ใน iframe แบบ sandbox ไม่มี allow-same-origin จึงอ่านคุกกี้/เซสชัน Supabase ไม่ได้
//   ทุกอย่างที่ใช้สิทธิ์ (ดาวน์โหลดไฟล์คลิป บันทึกโค้ด อัปโหลด MP4) ทำที่หน้านี้เท่านั้น
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/admin/ToastProvider";
import { btnAccent, btnPrimary, btnSecondary, cardClass, hintClass, inputClass, labelClass } from "@/components/ui/styles";
import { AnimationBridge, sameCode, type AnimationInfo, type ShotCode } from "@/lib/animation-bridge";
import { buildClipDocument, inspectClipHtml } from "@/lib/animation-clips";
import { sha256 } from "@/lib/animation-cache";
import { BUILTIN_CLIP, CLIP_BUCKET } from "@/lib/animation-config";
import {
  ExportCancelled,
  QUALITY,
  exportAnimationMp4,
  exportSupportProblem,
  type ExportQuality,
} from "@/lib/animation-export";
import { createClient } from "@/lib/supabase/client";
import {
  MAX_UPLOAD_BYTES,
  StorageConflictError,
  buildStoragePath,
  formatMB,
  publicUrl,
  uploadToStorage,
  validateFile,
} from "@/lib/storage";

import { useI18n } from "@/lib/i18n/client";
import { type Tr } from "@/lib/i18n/tr";
export type MediaOption = { id: string; episode_no: number; slug: string; title: string; video_169_path: string | null };
type Clip = { slug: string; title: string; htmlPath: string | null };

type Phase = "idle" | "exporting" | "uploading";

function formatEta(seconds: number, tr: Tr): string {
  if (seconds < 90) return tr("เหลือประมาณ {v1} วินาที", { v1: Math.max(1, Math.round(seconds)) });
  return tr("เหลือประมาณ {v1} นาที", { v1: Math.round(seconds / 60) });
}
function formatDuration(sec: number, tr: Tr): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return tr("{m}:{v1} นาที", { m, v1: String(s).padStart(2, "0") });
}
/** ขนาดไฟล์โดยประมาณ จากบิตเรตเป้าหมาย (วัดจริงกับเฟรมของคลิป ICIT: ภาพจริงอยู่ราว 90% ของเป้า) */
function estimateBytes(q: ExportQuality, seconds: number): number {
  return ((QUALITY[q].videoBps * 0.9 + QUALITY[q].audioBps) / 8) * seconds;
}

function StepNumber({ n, done }: { n: number; done: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex size-9 shrink-0 items-center justify-center rounded-full text-base font-bold text-white ${
        done ? "bg-teal-deep" : "bg-brand"
      }`}
    >
      {done ? "✓" : n}
    </span>
  );
}

export default function AnimationStudio({
  clip,
  initialCode,
  savedAt: initialSavedAt,
  storageReady,
  missingTable,
  media,
}: {
  clip: Clip;
  initialCode: ShotCode;
  savedAt: string | null;
  storageReady: boolean;
  missingTable: boolean;
  media: MediaOption[];
}) {
  const { tr } = useI18n();
  const { toast } = useToast();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const bridgeRef = useRef<AnimationBridge | null>(null);
  const initialRef = useRef(initialCode);
  const loadedRef = useRef(false);
  const clipHashRef = useRef("");

  // ---- โหลดไฟล์คลิป ----
  // คลิปของระบบอยู่ใน public/ ส่วนคลิปที่ Admin อัปโหลดอยู่ในบัคเก็ตส่วนตัว ดาวน์โหลดด้วยสิทธิ์ของ Admin แล้วฝังสะพานลงไปในไฟล์
  const [docUrl, setDocUrl] = useState<string | null>(null);
  const [clipError, setClipError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let url: string | null = null;
    (async () => {
      try {
        const bridgeRes = await fetch("/animation/bridge.js");
        if (!bridgeRes.ok) throw new Error(tr("โหลดตัวเชื่อมของหน้าแอนิเมชันไม่สำเร็จ"));
        let text: string;
        if (clip.htmlPath) {
          const { data, error } = await createClient().storage.from(CLIP_BUCKET).download(clip.htmlPath);
          if (error || !data) throw new Error(tr("ดาวน์โหลดไฟล์คลิปไม่สำเร็จ ตรวจว่าล็อกอินเป็น Admin และไฟล์ยังอยู่ในระบบ"));
          text = await data.text();
        } else {
          const res = await fetch(BUILTIN_CLIP.src);
          if (!res.ok) throw new Error(tr("โหลดไฟล์คลิปไม่สำเร็จ"));
          text = await res.text();
        }
        const problem = inspectClipHtml(text);
        if (problem) throw new Error(problem);
        const hash = await sha256(text);
        const doc = buildClipDocument(text, await bridgeRes.text());
        if (cancelled) return;
        clipHashRef.current = hash;
        url = URL.createObjectURL(new Blob([doc], { type: "text/html;charset=utf-8" }));
        setDocUrl(url);
      } catch (e) {
        if (!cancelled) setClipError(e instanceof Error ? e.message : tr("โหลดคลิปไม่สำเร็จ กรุณารีเฟรชหน้านี้"));
      }
    })();
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [clip.htmlPath, tr]);

  // ---- เชื่อมกับหน้าแอนิเมชันใน iframe ----
  const [ready, setReady] = useState(false);
  const [info, setInfo] = useState<AnimationInfo | null>(null);
  const [codeKnown, setCodeKnown] = useState(false);
  const [code, setCode] = useState<ShotCode>({});
  const [saved, setSaved] = useState<ShotCode>(initialCode);
  const [savedAt, setSavedAt] = useState<string | null>(initialSavedAt);
  const [saving, setSaving] = useState(false);
  const [loadNote, setLoadNote] = useState<string | null>(null);
  const [frameHeight, setFrameHeight] = useState(900);

  useEffect(() => {
    const iframe = frameRef.current;
    if (!docUrl || !iframe) return;
    const timers: { ping?: ReturnType<typeof setInterval> } = {};
    const bridge = new AnimationBridge(iframe, {
      onReady: () => {
        setReady(true);
        clearInterval(timers.ping);
        if (loadedRef.current) return;
        loadedRef.current = true;
        bridge
          .info()
          .then(setInfo)
          .catch(() => undefined);
        if (Object.keys(initialRef.current).length === 0) return;
        bridge
          .load(initialRef.current)
          .then((r) => {
            if (r.errors.length > 0) {
              const list = r.errors.map((e) => tr("ช็อต {shot}: {message}", { shot: e.shot, message: e.message })).join(" · ");
              setLoadNote(tr("โหลดโค้ดที่บันทึกไว้ไม่ได้บางช็อต (ใช้โค้ดต้นฉบับแทน) {list}", { list }));
            }
          })
          .catch(() => setLoadNote(tr("โหลดโค้ดที่บันทึกไว้ไม่สำเร็จ กรุณารีเฟรชหน้านี้")));
      },
      onCode: (c) => {
        setCode(c);
        setCodeKnown(true);
      },
      // ปรับความสูงกรอบตามเนื้อหาในคลิป ให้เห็นครบทั้งหน้าโดยไม่ต้องเลื่อนในกรอบ (หน้าหลักเลื่อนแทน)
      onSize: (h) => setFrameHeight((prev) => (Math.abs(prev - h) < 8 ? prev : Math.min(2600, Math.max(560, Math.ceil(h) + 2)))),
    });
    bridgeRef.current = bridge;
    // หน้าแอนิเมชันอาจโหลดเสร็จก่อนที่เราเริ่มฟัง จึงถามซ้ำจนกว่าจะตอบว่าพร้อม
    timers.ping = setInterval(() => bridge.hello(), 600);
    return () => {
      clearInterval(timers.ping);
      bridge.dispose();
      bridgeRef.current = null;
    };
  }, [docUrl, tr]);

  const dirty = ready && codeKnown && !sameCode(code, saved);
  const editedCount = Object.keys(saved).length;

  async function saveDraft() {
    if (saving) return;
    const snapshot = code;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/animation", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: clip.slug, code: snapshot }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string; updatedAt?: string } | null;
      if (!res.ok) throw new Error(data?.error ?? tr("บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง"));
      setSaved(snapshot);
      setSavedAt(data?.updatedAt ?? new Date().toISOString());
      toast(tr("บันทึกโค้ดที่แก้แล้ว"));
    } catch (e) {
      toast(e instanceof Error ? e.message : tr("บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง"), "error");
    } finally {
      setSaving(false);
    }
  }

  // ---- ส่งออกและอัปโหลด ----
  const [phase, setPhase] = useState<Phase>("idle");
  const [quality, setQuality] = useState<ExportQuality>("standard");
  const [progress, setProgress] = useState({ fraction: 0, label: "" });
  const [eta, setEta] = useState<number | null>(null);
  const [result, setResult] = useState<{ blob: Blob; url: string; shots: number; rendered: number; took: number } | null>(null);
  const [fresh, setFresh] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadFraction, setUploadFraction] = useState(0);
  const [uploaded, setUploaded] = useState<{ path: string; mediaId: string | null } | null>(null);
  const [mediaId, setMediaId] = useState("");
  const [episodeNo, setEpisodeNo] = useState("1");
  const [slug, setSlug] = useState(clip.slug === BUILTIN_CLIP.slug ? "icit" : clip.slug);
  const abortRef = useRef<AbortController | null>(null);
  const urlRef = useRef<string | null>(null);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  useEffect(() => {
    if (!dirty && phase === "idle") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, phase]);

  function pickMedia(id: string) {
    setMediaId(id);
    const m = media.find((x) => x.id === id);
    if (m) {
      setEpisodeNo(String(m.episode_no));
      setSlug(m.slug);
    }
  }

  async function startExport() {
    const bridge = bridgeRef.current;
    if (!bridge || phase !== "idle") return;
    const problem = exportSupportProblem();
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setUploaded(null);
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
    setResult(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase("exporting");
    setProgress({ fraction: 0, label: tr("เริ่มส่งออก") });
    setEta(null);
    const started = performance.now();
    try {
      const out = await exportAnimationMp4({
        bridge,
        quality,
        clip: { slug: clip.slug, hash: clipHashRef.current },
        fresh,
        signal: controller.signal,
        onProgress: (p) => {
          setProgress(p);
          const elapsed = (performance.now() - started) / 1000;
          setEta(p.fraction > 0.08 && p.fraction < 1 ? (elapsed / p.fraction) * (1 - p.fraction) : null);
        },
      });
      const url = URL.createObjectURL(out.blob);
      urlRef.current = url;
      setResult({ blob: out.blob, url, shots: out.shots, rendered: out.rendered, took: (performance.now() - started) / 1000 });
      setFresh(false);
      toast(tr("ส่งออกเสร็จแล้ว ตรวจตัวอย่างและขนาดไฟล์ในขั้นที่ 3"));
    } catch (e) {
      if (e instanceof ExportCancelled) toast(tr("ยกเลิกแล้ว ช็อตที่ทำเสร็จเก็บไว้ให้ กดส่งออกอีกครั้งเพื่อทำต่อ"), "info");
      else setError(e instanceof Error ? e.message : tr("ส่งออกไม่สำเร็จ กรุณาลองอีกครั้ง"));
    } finally {
      abortRef.current = null;
      setPhase("idle");
    }
  }

  const epNum = /^\d+$/.test(episodeNo.trim()) ? Number(episodeNo) : null;
  const slugOk = /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug);
  const tooBig = result ? result.blob.size > MAX_UPLOAD_BYTES : false;

  async function startUpload() {
    if (!result || phase !== "idle") return;
    if (!epNum || epNum <= 0 || !slugOk) {
      setError(tr("กรุณาเลือกหัวข้อปลายทาง หรือกรอกหมายเลขหัวข้อและ Slug (ตัวอักษรอังกฤษพิมพ์เล็ก ตัวเลข และ -) ให้ถูกต้องก่อน ระบบใช้ตั้งชื่อไฟล์"));
      return;
    }
    const file = new File([result.blob], `EP${String(epNum).padStart(2, "0")}_${slug}.mp4`, { type: "video/mp4" });
    const invalid = validateFile("video169", file);
    if (invalid) {
      setError(invalid);
      return;
    }
    setError(null);
    const supabase = createClient();
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) {
      setError(tr("เซสชันหมดอายุ กรุณาออกจากระบบแล้วเข้าสู่ระบบใหม่"));
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase("uploading");
    setUploadFraction(0);
    const previous = media.find((m) => m.id === mediaId)?.video_169_path ?? null;
    let path = buildStoragePath("video169", epNum, slug, file.name, previous);
    try {
      for (let attempt = 0; ; attempt++) {
        try {
          await uploadToStorage({
            kind: "video169",
            path,
            file,
            accessToken: token,
            onProgress: setUploadFraction,
            signal: controller.signal,
          });
          break;
        } catch (e) {
          if (!(e instanceof StorageConflictError)) throw e;
          if (attempt >= 19) throw new Error(tr("ชื่อไฟล์ซ้ำหลายครั้ง กรุณาลองใหม่อีกครั้ง"));
          path = buildStoragePath("video169", epNum, slug, file.name, path);
          setUploadFraction(0);
        }
      }
      setUploaded({ path, mediaId: mediaId || null });
      toast(tr("อัปโหลดวิดีโอเข้าคลังแล้ว"));
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("อัปโหลดไม่สำเร็จ กรุณาลองใหม่อีกครั้ง"));
    } finally {
      abortRef.current = null;
      setPhase("idle");
    }
  }

  const exporting = phase === "exporting";
  const uploading = phase === "uploading";
  const percent = Math.round(progress.fraction * 100);
  const uploadPercent = Math.round(uploadFraction * 100);

  const step1Status = !ready
    ? tr("กำลังโหลดคลิป…")
    : dirty
      ? tr("มีการแก้ที่ยังไม่ได้บันทึก")
      : editedCount > 0
        ? tr("บันทึกแล้ว {editedCount} ช็อต", { editedCount })
        : tr("ยังไม่ได้แก้ (ใช้ต้นฉบับ)");
  const step2Status = exporting ? tr("กำลังส่งออก {percent}%", { percent }) : result ? tr("ส่งออกแล้ว {v1}", { v1: formatMB(result.blob.size) }) : tr("ยังไม่ได้ส่งออก");
  const step3Status = uploading ? tr("กำลังอัปโหลด {uploadPercent}%", { uploadPercent }) : uploaded ? tr("อัปโหลดแล้ว") : tr("ยังไม่ได้อัปโหลด");

  return (
    <div className="space-y-8">
      {/* สรุปสถานะ 3 ขั้นตอน */}
      <ol className="grid gap-3 md:grid-cols-3" aria-label={tr("ขั้นตอนทั้งหมด")}>
        {[
          { n: 1, title: tr("แก้โค้ด"), status: step1Status, done: ready && !dirty && editedCount > 0, href: "#step-1" },
          { n: 2, title: tr("ส่งออก MP4"), status: step2Status, done: !!result, href: "#step-2" },
          { n: 3, title: tr("อัปโหลดเข้าคลัง"), status: step3Status, done: !!uploaded, href: "#step-3" },
        ].map((s) => (
          <li key={s.n}>
            <a href={s.href} className={`${cardClass} flex items-center gap-3 p-4 transition-colors hover:border-navy`}>
              <StepNumber n={s.n} done={s.done} />
              <span className="min-w-0">
                <span className="block font-semibold">
                  {tr("ขั้นที่ {n} · {title}", { n: s.n, title: s.title })}
                </span>
                <span className="block text-sm text-muted">{s.status}</span>
              </span>
            </a>
          </li>
        ))}
      </ol>

      {/* ขั้นที่ 1 */}
      <section id="step-1" aria-labelledby="h-step-1" className={`${cardClass} scroll-mt-6 p-5`}>
        <div className="flex items-start gap-3">
          <StepNumber n={1} done={ready && !dirty && editedCount > 0} />
          <div className="min-w-0 flex-1">
            <h2 id="h-step-1" className="text-lg">
              {tr("ดูและแก้ไขคลิป")}
            </h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
              <li>{tr("เล่นดูคลิปในกรอบด้านล่างได้เลย (ถ้าไม่ต้องการแก้อะไร ข้ามไปขั้นที่ 2)")}</li>
              <li>{tr("เลือกช็อต (ฉาก) ที่ต้องการในกรอบ แล้วแก้โค้ด ภาพจะเปลี่ยนตามทันที")}</li>
              <li>{tr("แก้เสร็จกด “บันทึกโค้ดที่แก้” ครั้งหน้าเปิดคลิปนี้จะได้โค้ดล่าสุดกลับมา")}</li>
              <li>{tr("การแก้ข้อความของตัวละครไม่เปลี่ยนเสียง เพราะเสียงพากย์ฝังอยู่ในคลิปเป็นไฟล์สำเร็จรูป")}</li>
            </ul>
          </div>
        </div>

        {info ? (
          <p className="mt-4 text-sm text-muted">
            {tr("ข้อมูลคลิป: ความยาว ")}<strong className="text-ink">{formatDuration(info.total, tr)}</strong>{tr(" · {shots} ช็อต · ภาพต้นฉบับ {width}×{height}", { shots: info.shots, width: info.width, height: info.height })}
          </p>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-canvas px-4 py-3">
          <p role="status" className="text-sm">
            <span className="font-semibold">{tr("สถานะ: ")}</span>
            {step1Status}
            {ready && !dirty && savedAt ? (
              <span suppressHydrationWarning className="text-muted">{tr(" · บันทึกล่าสุด {v1}", { v1: new Date(savedAt).toLocaleString("th-TH") })}</span>
            ) : null}
          </p>
          <button
            type="button"
            className={btnPrimary}
            disabled={!ready || !dirty || saving || !storageReady}
            onClick={() => void saveDraft()}
          >
            {saving ? tr("กำลังบันทึก…") : tr("บันทึกโค้ดที่แก้")}
          </button>
        </div>
        {missingTable ? (
          <p role="alert" className="mt-3 rounded-lg bg-red/10 px-3 py-2 text-sm text-red-strong">
            {tr("ยังบันทึกลงฐานข้อมูลไม่ได้ เพราะยังไม่มีตาราง ")}<code>animation_drafts</code>{tr(" ใน Supabase กรุณารันไฟล์ ")}
            <code>supabase/patches/animation_drafts.sql</code>{tr(" ใน SQL Editor แล้วรีเฟรชหน้านี้ (ตอนนี้แก้และส่งออกวิดีโอได้ตามปกติ)")}
          </p>
        ) : !storageReady ? (
          <p role="alert" className="mt-3 rounded-lg bg-red/10 px-3 py-2 text-sm text-red-strong">
            {tr("โหลดโค้ดที่บันทึกไว้ไม่สำเร็จ ตรวจการเชื่อมต่อ Supabase และสิทธิ์ของบัญชี (ตอนนี้บันทึกโค้ดไม่ได้)")}
          </p>
        ) : null}
        {loadNote ? (
          <p role="status" className="mt-3 rounded-lg bg-peri/10 px-3 py-2 text-sm text-ink">
            {loadNote}
          </p>
        ) : null}
        {clipError ? (
          <p role="alert" className="mt-3 rounded-lg bg-red/10 px-3 py-2 text-sm text-red-strong">
            {clipError}
          </p>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted">{tr("กรอบด้านล่างขยายตามเนื้อหา เลื่อนหน้านี้ลงเพื่อดูส่วนล่างของเครื่องมือแก้โค้ด")}</p>
          <button
            type="button"
            className={btnSecondary}
            disabled={!ready}
            onClick={() => void frameRef.current?.requestFullscreen?.().catch(() => undefined)}
          >
            {tr("ขยายเต็มจอ")}
          </button>
        </div>
        <div className="relative mt-2 overflow-hidden rounded-lg border border-line">
          <iframe
            ref={frameRef}
            src={docUrl ?? undefined}
            title={tr("คลิปแอนิเมชัน {title} และหน้าแก้โค้ด", { title: clip.title })}
            sandbox="allow-scripts allow-downloads"
            allow="fullscreen; autoplay; clipboard-write"
            allowFullScreen
            style={{ height: frameHeight }}
            className="block w-full bg-[#111a30]"
          />
          {!ready && !clipError ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#111a30]/80 text-sm text-white">
              {tr("กำลังโหลดคลิป (ไฟล์ราว 5 MB)…")}
            </div>
          ) : null}
        </div>
      </section>

      {/* ขั้นที่ 2 */}
      <section id="step-2" aria-labelledby="h-step-2" className={`${cardClass} scroll-mt-6 p-5`}>
        <div className="flex items-start gap-3">
          <StepNumber n={2} done={!!result} />
          <div className="min-w-0 flex-1">
            <h2 id="h-step-2" className="text-lg">
              {tr("ส่งออกเป็นวิดีโอ MP4")}
            </h2>
            <p className={hintClass}>
              {tr("สร้างไฟล์ 1280×720 (720p) พร้อมเสียง ครั้งแรกสร้างทั้งคลิป ครั้งต่อไปสร้างใหม่เฉพาะช็อตที่แก้ ใช้โค้ดล่าสุดในกรอบขั้นที่ 1 (ที่ยังไม่บันทึกก็ใช้ได้) ทำในเบราว์เซอร์ของคุณ ใช้ Chrome หรือ Edge บนคอมพิวเตอร์ ห้ามปิดหรือรีเฟรชหน้านี้ระหว่างส่งออก")}
            </p>
          </div>
        </div>

        <fieldset className="mt-4" disabled={phase !== "idle"}>
          <legend className={labelClass}>{tr("เลือกคุณภาพ")}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {(Object.keys(QUALITY) as ExportQuality[]).map((k) => {
              const est = info ? estimateBytes(k, info.total) : null;
              return (
                <label
                  key={k}
                  className={`flex cursor-pointer gap-3 rounded-lg border p-4 ${
                    quality === k ? "border-navy bg-canvas ring-1 ring-navy" : "border-line"
                  }`}
                >
                  <input
                    type="radio"
                    name="quality"
                    value={k}
                    checked={quality === k}
                    onChange={() => setQuality(k)}
                    className="mt-1 size-4 accent-brand"
                  />
                  <span>
                    <span className="block font-semibold">{tr(QUALITY[k].label)}</span>
                    <span className="block text-sm text-muted">
                      {est !== null ? tr("ขนาดโดยประมาณ {v1}", { v1: formatMB(est) }) : tr("ขนาดโดยประมาณจะแสดงเมื่อคลิปโหลดเสร็จ")}
                      {est !== null && est > MAX_UPLOAD_BYTES ? tr(" (อาจเกิน 50 MB แนะนำให้เลือกแบบประหยัดพื้นที่)") : ""}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm">
          <input
            type="checkbox"
            checked={fresh}
            disabled={phase !== "idle"}
            onChange={(e) => setFresh(e.target.checked)}
            className="mt-1 size-4 accent-brand"
          />
          <span>
            <span className="block font-semibold">{tr("สร้างใหม่ทั้งคลิป")}</span>
            <span className="block text-muted">{tr("ปกติไม่ต้องเลือก ใช้เมื่อภาพในไฟล์ที่ได้ไม่ตรงกับตัวอย่างในขั้นที่ 1")}</span>
          </span>
        </label>

        {info?.software ? (
          <div role="note" className="mt-4 rounded-lg border border-amber bg-amber/15 px-4 py-3 text-sm text-ink">
            <p className="font-semibold">{tr("เบราว์เซอร์นี้ไม่ได้ใช้การ์ดจอ การส่งออกและการเล่นตัวอย่างจะช้ากว่าปกติมาก")}</p>
            <p className="mt-1">
              {tr("วิธีแก้: เปิด chrome://settings/system แล้วเปิด “Use graphics acceleration when available” จากนั้นกด Relaunch (บันทึกโค้ดที่แก้ก่อน)")}
            </p>
          </div>
        ) : null}
        {info?.gpu ? <p className="mt-3 text-xs text-muted">{tr("ตัวประมวลผลภาพที่ใช้: {gpu}", { gpu: info.gpu })}</p> : null}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="button" className={btnAccent} disabled={!ready || phase !== "idle"} onClick={() => void startExport()}>
            {result ? tr("ส่งออกใหม่") : tr("เริ่มส่งออก MP4")}
          </button>
          {exporting ? (
            <button type="button" className={btnSecondary} onClick={() => abortRef.current?.abort()}>
              {tr("ยกเลิกการส่งออก")}
            </button>
          ) : null}
          {!ready ? <span className="text-sm text-muted">{tr("รอให้คลิปในขั้นที่ 1 โหลดเสร็จก่อน")}</span> : null}
        </div>

        {exporting ? (
          <div className="mt-4" aria-live="polite">
            <div
              role="progressbar"
              aria-label={tr("กำลังส่งออกวิดีโอ")}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              className="h-2.5 w-full overflow-hidden rounded-full bg-line"
            >
              <div className="h-full bg-teal transition-[width]" style={{ width: `${percent}%` }} />
            </div>
            <p className="mt-1 text-sm text-muted">
              {progress.label} · {percent}%{eta !== null ? ` · ${formatEta(eta, tr)}` : ""}
            </p>
          </div>
        ) : null}

        {error && !result ? (
          <p role="alert" className="mt-4 rounded-lg bg-red/10 px-3 py-2 text-sm text-red-strong">
            {error}
          </p>
        ) : null}
        {result ? (
          <p role="status" className="mt-4 rounded-lg bg-teal/10 px-3 py-2 text-sm text-teal-strong">
            {tr("ส่งออกเสร็จแล้ว ขนาดไฟล์ {v1} ไปต่อที่ขั้นที่ 3 เพื่อดูตัวอย่างและอัปโหลด", { v1: formatMB(result.blob.size) })}
            <span className="block">
              {tr("สร้างใหม่ {rendered} จาก {shots} ช็อต ใช้เวลา {time}", {
                rendered: result.rendered,
                shots: result.shots,
                time: formatDuration(result.took, tr),
              })}
            </span>
          </p>
        ) : null}
      </section>

      {/* ขั้นที่ 3 */}
      <section
        id="step-3"
        aria-labelledby="h-step-3"
        className={`${cardClass} scroll-mt-6 p-5 ${result ? "" : "bg-canvas"}`}
      >
        <div className="flex items-start gap-3">
          <StepNumber n={3} done={!!uploaded} />
          <div className="min-w-0 flex-1">
            <h2 id="h-step-3" className="text-lg">
              {tr("ตรวจตัวอย่างและอัปโหลดเข้าคลังสื่อ")}
            </h2>
            {!result ? (
              <p className={hintClass}>
                {tr("ขั้นนี้ยังใช้ไม่ได้ เพราะยังไม่ได้ส่งออกวิดีโอในขั้นที่ 2 ส่งออกเสร็จแล้วตัวอย่างวิดีโอและปุ่มอัปโหลดจะปรากฏที่นี่")}
              </p>
            ) : (
              <p className={hintClass}>
                {tr("ดูตัวอย่างให้แน่ใจว่าถูกต้อง แล้วอัปโหลดเข้าคลัง ไฟล์จะยังไม่ขึ้นหน้านักศึกษาจนกว่าคุณจะไปเลือกไฟล์นี้ที่หน้าแก้ไขสื่อและเผยแพร่")}
              </p>
            )}
          </div>
        </div>

        {result ? (
          <div className="mt-4 space-y-4">
            <video src={result.url} controls preload="metadata" className="w-full max-w-xl rounded-lg bg-black ring-1 ring-line">
              {tr("เบราว์เซอร์นี้เล่นวิดีโอไม่ได้")}
            </video>
            <p className={`text-sm ${tooBig ? "font-semibold text-red-strong" : "text-ink"}`}>
              {tr("ขนาดไฟล์ {v1} จาก {v2} ที่ระบบรับได้{v3}", { v1: formatMB(result.blob.size), v2: formatMB(MAX_UPLOAD_BYTES), v3: tooBig ? tr(" ใหญ่เกินไป กรุณากลับไปขั้นที่ 2 เลือก “ประหยัดพื้นที่” แล้วส่งออกใหม่") : "" })}
            </p>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <label htmlFor="anim-media" className={labelClass}>
                  {tr("ใช้กับหัวข้อไหน (ระบบใช้ตั้งชื่อไฟล์และนับเวอร์ชัน)")}
                </label>
                <select
                  id="anim-media"
                  className={inputClass}
                  value={mediaId}
                  disabled={phase !== "idle" || !!uploaded}
                  onChange={(e) => pickMedia(e.target.value)}
                >
                  <option value="">{tr("— เลือกหัวข้อ หรือกรอกเองด้านล่าง —")}</option>
                  {media.map((m) => (
                    <option key={m.id} value={m.id}>
                      {tr("หัวข้อ {episode_no} · {title}", { episode_no: m.episode_no, title: m.title })}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="anim-ep" className={labelClass}>
                  {tr("หมายเลขหัวข้อ")}
                </label>
                <input
                  id="anim-ep"
                  className={inputClass}
                  inputMode="numeric"
                  value={episodeNo}
                  disabled={phase !== "idle" || !!uploaded}
                  onChange={(e) => setEpisodeNo(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="anim-slug" className={labelClass}>
                  Slug
                </label>
                <input
                  id="anim-slug"
                  className={inputClass}
                  value={slug}
                  disabled={phase !== "idle" || !!uploaded}
                  onChange={(e) => setSlug(e.target.value.toLowerCase())}
                />
                <p className={hintClass}>{tr("ตัวอักษรอังกฤษพิมพ์เล็ก ตัวเลข และ - เช่น icit")}</p>
              </div>
            </div>

            {error ? (
              <p role="alert" className="rounded-lg bg-red/10 px-3 py-2 text-sm text-red-strong">
                {error}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                className={btnPrimary}
                disabled={tooBig || phase !== "idle" || !!uploaded}
                onClick={() => void startUpload()}
              >
                {uploading ? tr("กำลังอัปโหลด…") : uploaded ? tr("อัปโหลดแล้ว") : tr("อัปโหลดเข้าคลังสื่อ")}
              </button>
              <a className={btnSecondary} href={result.url} download={`EP${String(epNum ?? 1).padStart(2, "0")}_${slug || "clip"}.mp4`}>
                {tr("ดาวน์โหลดไฟล์เก็บไว้")}
              </a>
              {uploading ? (
                <button type="button" className={btnSecondary} onClick={() => abortRef.current?.abort()}>
                  {tr("ยกเลิกอัปโหลด")}
                </button>
              ) : null}
            </div>

            {uploading ? (
              <div aria-live="polite">
                <div
                  role="progressbar"
                  aria-label={tr("กำลังอัปโหลดวิดีโอ")}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={uploadPercent}
                  className="h-2.5 w-full overflow-hidden rounded-full bg-line"
                >
                  <div className="h-full bg-teal transition-[width]" style={{ width: `${uploadPercent}%` }} />
                </div>
                <p className="mt-1 text-sm text-muted">{tr("กำลังอัปโหลด {uploadPercent}% อย่าปิดหน้านี้", { uploadPercent })}</p>
              </div>
            ) : null}

            {uploaded ? (
              <div role="status" className="space-y-2 rounded-lg bg-teal/10 px-4 py-3 text-sm text-teal-strong">
                <p>
                  {tr("อัปโหลดเสร็จแล้วที่ ")}<code className="break-all">{uploaded.path}</code>{" "}
                  <a className="font-medium underline" href={publicUrl(uploaded.path)} target="_blank" rel="noreferrer">
                    {tr("เปิดดูไฟล์")}
                  </a>
                </p>
                <p className="font-semibold">{tr("ขั้นต่อไป (ทำให้นักศึกษาเห็นวิดีโอ):")}</p>
                <ol className="list-decimal space-y-1 pl-5">
                  <li>
                    {tr("เปิด ")}
                    <Link className="font-medium underline" href={uploaded.mediaId ? `/admin/media/${uploaded.mediaId}` : "/admin/media"}>
                      {uploaded.mediaId ? tr("หน้าแก้ไขสื่อของหัวข้อนี้") : tr("คลังสื่อ")}
                    </Link>
                  </li>
                  <li>{tr("ที่ช่องวิดีโอ 16:9 กด “เลือกจากคลัง” แล้วเลือกไฟล์ที่เพิ่งอัปโหลด")}</li>
                  <li>{tr("กด “บันทึก” (ตั้งสถานะเผยแพร่เมื่อพร้อมให้นักศึกษาดู)")}</li>
                </ol>
              </div>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
