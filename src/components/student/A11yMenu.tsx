"use client";

// เมนูปรับการแสดงผล: ขนาดตัวอักษร + ระยะห่างข้อความ + ถนอมสายตา + ลดการเคลื่อนไหว + ความคมชัดสูง
// ค่าทั้งหมดจำในเครื่อง ใช้กับทุกหน้า (ภาษาและธีมสว่าง/มืดมีปุ่มสลับแยกบนแถบอยู่แล้ว จึงไม่ซ้ำในเมนูนี้ ปุ่ม "รีเซ็ต" คืนธีมเป็น "ตามระบบ")
import { useEffect, useId, useRef, useState } from "react";
import { COMFORTS, DEFAULT_PREFS, SPACINGS, TEXT_SIZE_PERCENT, TEXT_SIZES } from "@/lib/display-prefs";
import { useI18n } from "@/lib/i18n/client";
import { useDisplayPrefs } from "@/lib/use-display-prefs";

const choice = (active: boolean) =>
  `min-h-11 rounded-md px-2 py-2 text-sm font-medium ring-1 transition-colors ${
    active ? "bg-brand text-white ring-navy" : "bg-surface text-navy ring-line-strong hover:bg-canvas"
  }`;

export default function A11yMenu() {
  const { prefs, setText, setContrast, setReduceMotion, setSpacing, setComfort, reset } = useDisplayPrefs();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const changed =
    prefs.text !== DEFAULT_PREFS.text ||
    prefs.contrast !== DEFAULT_PREFS.contrast ||
    prefs.theme !== DEFAULT_PREFS.theme ||
    prefs.reduceMotion !== DEFAULT_PREFS.reduceMotion ||
    prefs.spacing !== DEFAULT_PREFS.spacing ||
    prefs.comfort !== DEFAULT_PREFS.comfort;

  return (
    <div ref={wrapRef} className="relative">
      <button
        ref={btnRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex min-h-11 items-center gap-1 whitespace-nowrap rounded-md border px-3 text-sm font-medium text-navy transition-colors hover:bg-canvas sm:px-3.5 ${
          changed ? "border-navy bg-canvas" : "border-line-strong bg-surface"
        }`}
      >
        <span aria-hidden="true" className="font-heading">
          Aa
        </span>{" "}
        <span className="sr-only xl:not-sr-only">{t.settings.button}</span>
      </button>

      {open ? (
        <div
          id={panelId}
          role="group"
          aria-label={t.settings.title}
          className="fixed inset-x-4 top-[4.5rem] z-40 max-h-[calc(100vh-6rem)] overflow-y-auto rounded-lg border border-line bg-surface p-5 text-ink shadow-xl sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-80"
        >
          <p className="text-sm font-semibold text-ink">{t.settings.textSize}</p>
          <div role="group" aria-label={t.settings.textSize} className="mt-2 grid grid-cols-3 gap-2">
            {TEXT_SIZES.map((s) => (
              <button key={s} type="button" aria-pressed={prefs.text === s} onClick={() => setText(s)} className={choice(prefs.text === s)}>
                {t.settings.sizes[s]}
                <span className="block text-xs font-normal opacity-80">{TEXT_SIZE_PERCENT[s]}%</span>
              </button>
            ))}
          </div>

          <p className="mt-5 text-sm font-semibold text-ink">{t.settings.spacing}</p>
          <div role="group" aria-label={t.settings.spacing} className="mt-2 grid grid-cols-3 gap-2">
            {SPACINGS.map((m) => (
              <button key={m} type="button" aria-pressed={prefs.spacing === m} onClick={() => setSpacing(m)} className={choice(prefs.spacing === m)}>
                {t.settings.spacings[m]}
              </button>
            ))}
          </div>

          <p className="mt-5 text-sm font-semibold text-ink">{t.settings.comfort}</p>
          <div role="group" aria-label={t.settings.comfort} className="mt-2 grid grid-cols-3 gap-2">
            {COMFORTS.map((m) => (
              <button key={m} type="button" aria-pressed={prefs.comfort === m} onClick={() => setComfort(m)} className={choice(prefs.comfort === m)}>
                {t.settings.comforts[m]}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-sm text-muted">{t.settings.comfortHint}</p>

          <div className="mt-5 flex items-center justify-between gap-3">
            <span id={`${panelId}-motion`} className="text-sm font-semibold text-ink">
              {t.settings.reduceMotion}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.reduceMotion}
              aria-labelledby={`${panelId}-motion`}
              onClick={() => setReduceMotion(!prefs.reduceMotion)}
              className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                prefs.reduceMotion ? "bg-teal-deep" : "bg-input"
              }`}
            >
              <span
                aria-hidden="true"
                className={`absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform ${
                  prefs.reduceMotion ? "translate-x-5" : ""
                }`}
              />
            </button>
          </div>
          <p className="mt-1.5 text-sm text-muted">{t.settings.reduceMotionHint}</p>

          <div className="mt-5 flex items-center justify-between gap-3">
            <span id={`${panelId}-contrast`} className="text-sm font-semibold text-ink">
              {t.settings.contrast}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.contrast}
              aria-labelledby={`${panelId}-contrast`}
              onClick={() => setContrast(!prefs.contrast)}
              className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                prefs.contrast ? "bg-teal-deep" : "bg-input"
              }`}
            >
              <span
                aria-hidden="true"
                className={`absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform ${
                  prefs.contrast ? "translate-x-5" : ""
                }`}
              />
            </button>
          </div>
          <p className="mt-1.5 text-sm text-muted">{t.settings.contrastHint}</p>

          <button
            type="button"
            onClick={reset}
            disabled={!changed}
            className="mt-5 min-h-11 w-full rounded-md border border-line-strong px-3 py-2 text-sm font-medium text-navy hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-50"
          >
            {t.settings.reset}
          </button>
        </div>
      ) : null}
    </div>
  );
}
