"use client";

import { useState, useSyncExternalStore } from "react";
import { useToast } from "@/components/admin/ToastProvider";
import QrImage from "@/components/ui/QrImage";
import { btnPrimary, btnSecondary, cardClass } from "@/components/ui/styles";
import { copyText, isLocalUrl, qrPng, qrSvg, saveBlob } from "@/lib/qr";

import { useI18n } from "@/lib/i18n/client";
export type QrTarget = { path: string; title: string; fileName: string };

const noSubscribe = () => () => undefined;

export default function QrManager({ targets, base, loadFailed }: { targets: QrTarget[]; base: string | null; loadFailed: boolean }) {
  const { tr } = useI18n();
  const { toast } = useToast();
  const [path, setPath] = useState(targets[0].path);
  // ยังไม่ได้ขึ้นออนไลน์ (base = null) ใช้ที่อยู่ที่เปิดอยู่ ซึ่งรู้ได้เฉพาะฝั่งเบราว์เซอร์
  const origin = useSyncExternalStore(noSubscribe, () => base ?? window.location.origin, () => base);
  const target = targets.find((x) => x.path === path) ?? targets[0];
  const url = origin ? new URL(target.path, origin).href : null;

  async function download(kind: "png" | "svg") {
    if (!url) return;
    try {
      saveBlob(kind === "png" ? await qrPng(url, 2000) : qrSvg(url), `${target.fileName}-qr.${kind}`);
      toast(tr("ดาวน์โหลดคิวอาร์แล้ว ลองสแกนด้วยมือถือก่อนนำไปพิมพ์"));
    } catch {
      toast(tr("สร้างไฟล์คิวอาร์ไม่สำเร็จ กรุณาลองอีกครั้ง"), "error");
    }
  }

  async function copy() {
    if (!url) return;
    if (await copyText(url)) toast(tr("คัดลอกลิงก์แล้ว"));
    else toast(tr("คัดลอกอัตโนมัติไม่ได้ กรุณาเลือกลิงก์แล้วคัดลอกเอง"), "error");
  }

  return (
    <div className="space-y-6">
      {url && isLocalUrl(url) ? (
        <div role="note" className="rounded-lg border-[1.5px] border-amber bg-amber/15 px-5 py-4 text-sm text-ink">
          <p className="font-semibold">{tr("ยังไม่ควรพิมพ์คิวอาร์นี้")}</p>
          <p className="mt-1">
            {tr("ตอนนี้เปิดเว็บจากเครื่องของคุณ ({origin}) มือถือเครื่องอื่นสแกนแล้วเข้าไม่ได้ เมื่อขึ้นเว็บออนไลน์แล้ว หน้านี้จะใช้ที่อยู่จริงให้เอง", { origin: origin ?? "" })}
          </p>
        </div>
      ) : null}
      {loadFailed ? (
        <p role="alert" className="rounded-lg bg-red/10 px-4 py-3 text-sm text-red-strong">
          {tr("โหลดรายการหัวข้อไม่สำเร็จ ใช้ได้เฉพาะคิวอาร์ของหน้าหลัก กรุณารีเฟรชหน้านี้")}
        </p>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-[1.2fr_1fr]">
        <section aria-labelledby="qr-pick" className={cardClass}>
          <div className="card-head px-6 py-4">
            <h2 id="qr-pick" className="text-lg">
              {tr("เลือกหน้าที่ต้องการ")}
            </h2>
          </div>
          <fieldset className="p-3">
            <legend className="sr-only">{tr("เลือกหน้าที่ต้องการ")}</legend>
            {targets.map((x) => (
              <label
                key={x.path}
                className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-md px-3 py-2 ${x.path === path ? "bg-tint font-semibold" : "hover:bg-canvas"}`}
              >
                <input type="radio" name="qr-target" value={x.path} checked={x.path === path} onChange={() => setPath(x.path)} className="size-4 shrink-0 accent-brand" />
                <span className="min-w-0">
                  <span className="block">{x.title}</span>
                  <span className="block truncate text-xs font-normal text-muted">{x.path}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <p className="border-t border-line px-6 py-4 text-sm text-muted">{tr("แสดงเฉพาะหัวข้อที่เผยแพร่อยู่ ฉบับร่างยังไม่มีคิวอาร์ เพราะนักศึกษาเปิดไม่ได้")}</p>
        </section>

        <section aria-labelledby="qr-get" className={`${cardClass} lg:sticky lg:top-6`}>
          <div className="card-head px-6 py-4">
            <h2 id="qr-get" className="text-lg">
              {tr("คิวอาร์ของหน้านี้")}
            </h2>
          </div>
          <div className="p-6">
            <p className="text-center font-semibold">{target.title}</p>
            {url ? (
              <QrImage value={url} label={tr("คิวอาร์โค้ดไปที่ {title}", { title: target.title })} className="mx-auto mt-4 w-full max-w-64 border border-line" />
            ) : (
              <div className="mx-auto mt-4 aspect-square w-full max-w-64 rounded-lg bg-canvas" />
            )}
            <p className="mt-3 text-center text-sm break-all text-muted select-all">{url}</p>
            <div className="mt-5 grid gap-2">
              <button type="button" onClick={() => void download("png")} className={btnPrimary}>
                {tr("ดาวน์โหลด PNG (สไลด์ โปสเตอร์)")}
              </button>
              <button type="button" onClick={() => void download("svg")} className={btnSecondary}>
                {tr("ดาวน์โหลด SVG (งานพิมพ์ขนาดใหญ่)")}
              </button>
              <button type="button" onClick={() => void copy()} className={btnSecondary}>
                {tr("คัดลอกลิงก์")}
              </button>
            </div>
            <h3 className="mt-6 text-base">{tr("ก่อนพิมพ์")}</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
              <li>{tr("กว้างอย่างน้อย 2.5 ซม. บนเอกสาร ถ้าเป็นโปสเตอร์ให้กว้างราว 1 ใน 10 ของระยะที่คนยืนสแกน")}</li>
              <li>{tr("เว้นขอบขาวรอบคิวอาร์ไว้ ไม่ตัดออก และไม่กลับสีเป็นพื้นเข้ม")}</li>
              <li>{tr("ใส่ลิงก์เป็นตัวหนังสือไว้ใต้คิวอาร์ด้วย เผื่อสแกนไม่ได้")}</li>
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
