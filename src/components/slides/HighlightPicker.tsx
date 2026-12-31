"use client";

// ลากเมาส์ (หรือนิ้ว) บนรูปเพื่อวาดกรอบเน้น และปรับตัวเลขละเอียดได้
import { useRef, useState } from "react";
import { btnDangerText, btnSmall, hintClass, inputClass } from "@/components/ui/styles";
import { useI18n } from "@/lib/i18n/client";
import { MAX_HIGHLIGHTS, type Highlight } from "@/lib/slides";

type Props = { imageUrl: string; highlights: Highlight[]; onChange: (next: Highlight[]) => void };

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const round = (v: number) => Math.round(v * 1000) / 1000;
const pct = (h: Highlight) => ({ left: `${h.x * 100}%`, top: `${h.y * 100}%`, width: `${h.w * 100}%`, height: `${h.h * 100}%` });

export default function HighlightPicker({ imageUrl, highlights, onChange }: Props) {
  const { tr } = useI18n();
  const start = useRef<{ x: number; y: number } | null>(null);
  const [draft, setDraft] = useState<Highlight | null>(null);
  const isFull = highlights.length >= MAX_HIGHLIGHTS;

  const point = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: clamp((e.clientX - r.left) / r.width, 0, 1), y: clamp((e.clientY - r.top) / r.height, 0, 1) };
  };
  const rect = (a: { x: number; y: number }, b: { x: number; y: number }): Highlight => ({
    x: round(Math.min(a.x, b.x)),
    y: round(Math.min(a.y, b.y)),
    w: round(Math.abs(a.x - b.x)),
    h: round(Math.abs(a.y - b.y)),
  });

  const fields = [
    { key: "x", label: tr("ซ้าย %") },
    { key: "y", label: tr("บน %") },
    { key: "w", label: tr("กว้าง %") },
    { key: "h", label: tr("สูง %") },
  ] as const;

  return (
    <div>
      <div
        className={`relative select-none overflow-hidden rounded-md border-[1.5px] border-edge ${isFull ? "" : "cursor-crosshair touch-none"}`}
        onPointerDown={(e) => {
          if (isFull || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          start.current = point(e);
        }}
        onPointerMove={(e) => {
          if (start.current) setDraft(rect(start.current, point(e)));
        }}
        onPointerUp={(e) => {
          if (!start.current) return;
          const next = rect(start.current, point(e));
          start.current = null;
          setDraft(null);
          // คลิกเฉย ๆ หรือกรอบเล็กมาก ไม่นับ
          if (next.w > 0.02 && next.h > 0.02) onChange([...highlights, next]);
        }}
        onPointerCancel={() => {
          start.current = null;
          setDraft(null);
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- รูปจากผู้ใช้เป็น blob: ใช้ next/image ไม่ได้ */}
        <img src={imageUrl} alt={tr("รูปหน้าจอของฉากนี้")} draggable={false} className="block w-full" />
        {highlights.map((h, i) => (
          <span key={i} className="pointer-events-none absolute border-[3px] border-[#e8642c]" style={pct(h)}>
            <span className="absolute -top-px -left-px bg-[#e8642c] px-1.5 text-xs font-bold text-white">{i + 1}</span>
          </span>
        ))}
        {draft ? <span className="pointer-events-none absolute border-2 border-dashed border-[#e8642c]" style={pct(draft)} /> : null}
      </div>
      <p className={hintClass}>
        {isFull ? tr("ครบ 4 กรอบแล้ว ลบกรอบเดิมก่อนถ้าต้องการวาดใหม่") : tr("ลากบนรูปเพื่อวาดกรอบตรงจุดที่ต้องการเน้น")}
      </p>
      <ul className="mt-2 space-y-2">
        {highlights.map((h, i) => (
          <li key={i} className="flex flex-wrap items-end gap-2">
            <span className="min-h-11 content-center text-sm font-semibold">{tr("กรอบ {n}", { n: i + 1 })}</span>
            {fields.map((f) => (
              <label key={f.key} className="w-20 text-xs text-muted">
                {f.label}
                <input
                  type="number"
                  min={0}
                  max={100}
                  className={inputClass}
                  value={Math.round(h[f.key] * 100)}
                  onChange={(e) => {
                    const value = clamp(Number(e.target.value) / 100, 0, 1);
                    onChange(highlights.map((old, j) => (j === i ? { ...old, [f.key]: value } : old)));
                  }}
                />
              </label>
            ))}
            <button type="button" className={btnDangerText} onClick={() => onChange(highlights.filter((_, j) => j !== i))}>
              {tr("ลบ")}
            </button>
          </li>
        ))}
      </ul>
      {!isFull ? (
        <button type="button" className={`${btnSmall} mt-2`} onClick={() => onChange([...highlights, { x: 0.4, y: 0.45, w: 0.2, h: 0.1 }])}>
          {tr("เพิ่มกรอบกลางรูป")}
        </button>
      ) : null}
    </div>
  );
}
