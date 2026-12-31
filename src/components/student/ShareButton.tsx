"use client";

// ปุ่มแชร์ + หน้าต่างแชร์ (คิวอาร์โค้ด คัดลอกลิงก์ ส่งต่อผ่านแอป)
// - มือถือ: ปุ่ม "แชร์ผ่านแอปในเครื่อง" เปิดเมนูแชร์ของระบบ (LINE, Messenger ฯลฯ)
// - เบราว์เซอร์ที่ไม่มีเมนูแชร์ของระบบ: มีปุ่ม LINE / Facebook และคัดลอกลิงก์ให้
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import QrImage from "@/components/ui/QrImage";
import { btnAccent, btnSecondary, inputClass, labelClass } from "@/components/ui/styles";
import { useI18n } from "@/lib/i18n/client";
import { copyText, isLocalUrl, qrPng, saveBlob } from "@/lib/qr";

export default function ShareButton({
  path,
  title,
  base,
  fileName,
  onDark = false,
}: {
  /** ที่อยู่หน้าในเว็บ เช่น /topic/icit */
  path: string;
  title: string;
  /** ที่อยู่จริงของเว็บ (จาก publicSiteUrl) null = ใช้ที่อยู่ที่เปิดอยู่ */
  base: string | null;
  fileName: string;
  onDark?: boolean;
}) {
  const { t } = useI18n();
  const [url, setUrl] = useState<string | null>(null); // null = หน้าต่างปิดอยู่
  return (
    <>
      <button
        type="button"
        onClick={() => setUrl(new URL(path, base ?? window.location.origin).href)}
        className={
          onDark
            ? "inline-flex min-h-11 items-center justify-center gap-2 rounded-md border-[1.5px] border-white/70 px-5 py-2 text-base font-semibold text-white transition-colors hover:bg-white/15"
            : btnSecondary
        }
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="18" cy="5" r="2.6" />
          <circle cx="6" cy="12" r="2.6" />
          <circle cx="18" cy="19" r="2.6" />
          <path d="M8.3 10.7l7.4-4.3M8.3 13.3l7.4 4.3" />
        </svg>
        {t.share.button}
      </button>
      {/* วางหน้าต่างไว้ที่ body ไม่อย่างนั้นบนแถบสีเข้มของหน้าแรก หัวข้อจะได้ตัวอักษรสีขาวของแถบนั้นมาด้วย */}
      {url ? createPortal(<ShareDialog url={url} title={title} fileName={fileName} onClose={() => setUrl(null)} />, document.body) : null}
    </>
  );
}

function ShareDialog({ url, title, fileName, onClose }: { url: string; title: string; fileName: string; onClose: () => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState("");
  const canShare = typeof navigator.share === "function";

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  async function copy() {
    if (await copyText(url)) setNote(t.share.copied);
    else {
      // คัดลอกอัตโนมัติไม่ได้: เลือกข้อความไว้ให้ผู้ใช้คัดลอกเอง
      inputRef.current?.focus();
      inputRef.current?.select();
      setNote(t.share.copyFailed);
    }
  }

  async function nativeShare() {
    try {
      await navigator.share({ title, url });
    } catch (e) {
      // ผู้ใช้กดปิดเมนูแชร์เอง ไม่ใช่ข้อผิดพลาด
      if (!(e instanceof DOMException && e.name === "AbortError")) await copy();
    }
  }

  async function saveQr() {
    try {
      saveBlob(await qrPng(url, 1024), `${fileName}-qr.png`);
      setNote(t.share.saved);
    } catch {
      setNote(t.share.saveFailed);
    }
  }

  const link = encodeURIComponent(url);
  return (
    <dialog
      ref={ref}
      aria-labelledby="share-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) ref.current?.close();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(26rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border-[1.5px] border-edge bg-surface p-0 text-left text-ink shadow-2xl backdrop:bg-black/60"
    >
      <div className="card-head flex items-center justify-between gap-3 py-2 pr-2 pl-5">
        <h2 id="share-title" className="text-lg">
          {t.share.title}
        </h2>
        <button
          type="button"
          onClick={() => ref.current?.close()}
          aria-label={t.share.close}
          className="flex size-11 shrink-0 items-center justify-center rounded-md hover:bg-black/10 dark:hover:bg-white/10"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <div className="p-5">
        <p className="text-center font-semibold">{title}</p>
        <QrImage value={url} label={t.share.qrAlt(title)} className="mx-auto mt-3 w-52 border border-line" />
        <p className="mt-2 text-center text-sm text-muted">{t.share.scan}</p>
        {isLocalUrl(url) ? (
          <p className="mt-3 rounded-lg bg-amber/15 px-3 py-2 text-sm text-ink">{t.share.localOnly}</p>
        ) : null}

        <label htmlFor="share-url" className={`${labelClass} mt-4`}>
          {t.share.link}
        </label>
        <input ref={inputRef} id="share-url" readOnly value={url} onFocus={(e) => e.target.select()} className={`${inputClass} text-sm`} />

        <p role="status" className="mt-1 min-h-6 text-sm font-medium text-teal-strong">
          {note}
        </p>
        <div className="mt-1 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => void copy()} className={`${canShare ? btnSecondary : btnAccent} px-3`}>
            {t.share.copy}
          </button>
          <button type="button" onClick={() => void saveQr()} className={`${btnSecondary} px-3`}>
            {t.share.save}
          </button>
          {canShare ? (
            <button type="button" onClick={() => void nativeShare()} className={`${btnAccent} col-span-2`}>
              {t.share.native}
            </button>
          ) : (
            <>
              <p className="col-span-2 mt-2 text-sm font-semibold">{t.share.openIn}</p>
              <a href={`https://social-plugins.line.me/lineit/share?url=${link}`} target="_blank" rel="noopener noreferrer" className={`${btnSecondary} px-3`}>
                {t.share.line}
              </a>
              <a href={`https://www.facebook.com/sharer/sharer.php?u=${link}`} target="_blank" rel="noopener noreferrer" className={`${btnSecondary} px-3`}>
                {t.share.facebook}
              </a>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
