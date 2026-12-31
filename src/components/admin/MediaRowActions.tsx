"use client";

// ปุ่มย้ายไปถังขยะ กู้คืน และลบถาวร ใช้ใน /admin/media/[id] และ /admin/media/trash
import { useRouter } from "next/navigation";
import { useState } from "react";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import { btnDangerText } from "@/components/ui/styles";
import { useToast } from "@/components/admin/ToastProvider";

import { useI18n } from "@/lib/i18n/client";
import { trNow } from "@/lib/i18n/tr";
async function call(url: string, method: string): Promise<string | null> {
  try {
    const res = await fetch(url, { method });
    if (res.ok) return null;
    const data = await res.json().catch(() => ({}));
    return data.error ?? trNow("ทำรายการไม่สำเร็จ กรุณาลองใหม่");
  } catch {
    return trNow("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่");
  }
}

export function DeleteMediaButton({ id, title }: { id: string; title: string }) {
  const { tr } = useI18n();
  const router = useRouter();
  const { toast } = useToast();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    const err = await call(`/api/admin/media/${id}`, "DELETE");
    setBusy(false);
    if (err) {
      toast(err, "error");
      return setError(err);
    }
    toast(tr("ย้าย \"{title}\" ไปถังขยะแล้ว", { title }));
    router.push("/admin/media");
    router.refresh();
  }

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="inline-flex min-h-11 items-center rounded-md border border-red-strong/50 bg-surface px-5 text-base font-semibold text-red-strong transition-colors hover:bg-red/10"
      >
        {tr("ย้ายไปถังขยะ")}
      </button>
    );
  }
  return (
    <div className="space-y-3 rounded-lg bg-red/10 p-4 text-sm text-ink">
      <p>{tr("ย้าย “{title}” ไปถังขยะ? นักศึกษาจะมองไม่เห็นทันที (กู้คืนได้จากหน้าถังขยะภายใน 30 วัน)", { title })}</p>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={run}
          className="inline-flex min-h-11 items-center rounded-md bg-red-deep px-4 font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
        >
          {busy ? tr("กำลังย้าย...") : tr("ยืนยัน")}
        </button>
        <button
          type="button"
          onClick={() => setConfirming(false)}
          className="inline-flex min-h-11 items-center rounded-md border border-line-strong bg-surface px-4 text-navy hover:bg-canvas"
        >
          {tr("ยกเลิก")}
        </button>
      </div>
      {error ? <p role="alert" className="text-red-strong">{error}</p> : null}
    </div>
  );
}

export function RestoreMediaButton({ id }: { id: string }) {
  const { tr } = useI18n();
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    const err = await call(`/api/admin/media/${id}/restore`, "POST");
    setBusy(false);
    if (err) {
      toast(err, "error");
      return setError(err);
    }
    toast(tr("กู้คืนสื่อแล้ว"));
    router.refresh();
  }

  return (
    <div>
      <button
        type="button"
        disabled={busy}
        onClick={run}
        className="inline-flex min-h-10 items-center rounded-md border border-line-strong bg-surface px-4 text-sm font-medium text-navy transition-colors hover:bg-canvas disabled:opacity-60"
      >
        {busy ? tr("กำลังกู้คืน...") : tr("กู้คืน")}
      </button>
      {error ? <p role="alert" className="mt-1 max-w-xs text-xs text-red-strong">{error}</p> : null}
    </div>
  );
}

/** ลบถาวร: หัวข้อในถังขยะ (kind="media") หรือคลิปที่ไม่ได้ใช้ (kind="clip") */
export function PurgeButton({ kind, id, title }: { kind: "media" | "clip"; id: string; title: string }) {
  const { tr } = useI18n();
  const router = useRouter();
  const { toast } = useToast();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    const err = await call(kind === "media" ? `/api/admin/media/${id}?permanent=1` : `/api/admin/clips/${id}`, "DELETE");
    setBusy(false);
    setAsking(false);
    if (err) return toast(err, "error");
    toast(tr("ลบถาวรแล้ว"));
    router.refresh();
  }

  return (
    <>
      <button type="button" className={btnDangerText} aria-label={tr("ลบ {title} ถาวร", { title })} onClick={() => setAsking(true)}>
        {tr("ลบถาวร")}
      </button>
      <ConfirmDialog
        open={asking}
        danger
        busy={busy}
        title={tr("ลบถาวร?")}
        message={tr("“{title}” และไฟล์ที่ไม่มีหัวข้ออื่นใช้ จะถูกลบออกจาก Supabase ทันที นำกลับมาไม่ได้อีก", { title })}
        confirmLabel={tr("ลบถาวร")}
        onConfirm={run}
        onCancel={() => setAsking(false)}
      />
    </>
  );
}
