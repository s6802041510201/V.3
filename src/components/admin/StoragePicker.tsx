"use client";

import { useState } from "react";
import { btnSecondary, inputClass } from "@/components/ui/styles";
import { BUCKET, SLOTS, fileExtension, publicUrl, type SlotKind } from "@/lib/storage";
import { createClient } from "@/lib/supabase/client";

import { useI18n } from "@/lib/i18n/client";
const PAGE_SIZE = 50;

export default function StoragePicker({ kind, value, disabled, onSelect }: {
  kind: SlotKind;
  value: string;
  disabled: boolean;
  onSelect: (path: string) => void;
}) {
  const { tr } = useI18n();
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const slot = SLOTS[kind];

  async function load(search: string, pageOffset: number) {
    setLoading(true);
    setError("");
    try {
      const { data, error: listError } = await createClient().storage.from(BUCKET).list(slot.folder, {
        limit: PAGE_SIZE,
        offset: pageOffset,
        search: search.trim(),
        sortBy: { column: "name", order: "asc" },
      });
      if (listError) throw listError;
      const rows = data ?? [];
      const matching = rows.filter((file) => {
        if (!file.id || !slot.extensions.includes(fileExtension(file.name))) return false;
        if (slot.isVideo) return file.name.includes("_" + slot.suffix + "_");
        return true;
      }).map((file) => slot.folder + "/" + file.name);
      setFiles(matching);
      setOffset(pageOffset);
      setMore(rows.length === PAGE_SIZE);
    } catch {
      setError(tr("โหลดคลังไฟล์ไม่สำเร็จ กรุณาตรวจการเข้าสู่ระบบแล้วลองอีกครั้ง"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-3">
      <button type="button" disabled={disabled || loading} className={btnSecondary} aria-expanded={open}
        onClick={() => {
          if (open) setOpen(false);
          else {
            setOpen(true);
            setQuery("");
            void load("", 0);
          }
        }}>
        {open ? tr("ปิดคลังไฟล์") : tr("เลือกจากคลังไฟล์")}
      </button>
      {open ? (
        <div className="mt-3 space-y-3 rounded-lg border border-line bg-surface p-4">
          <div className="flex flex-wrap gap-2">
            <input aria-label={tr("ค้นหาชื่อไฟล์")} placeholder={tr("ค้นหาชื่อไฟล์")} value={query}
              onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void load(query, 0); } }} className={inputClass} disabled={loading} />
            <button type="button" onClick={() => void load(query, 0)} className={btnSecondary} disabled={loading}>{tr("ค้นหา")}</button>
          </div>
          {loading ? <p role="status">{tr("กำลังโหลดไฟล์...")}</p> : null}
          {error ? <p role="alert" className="text-sm text-red-strong">{error}</p> : null}
          {!loading && !error && files.length === 0 ? <p className="text-sm text-muted">{tr("ไม่พบไฟล์ในหน้านี้ ลองค้นหาหรือดูหน้าถัดไป")}</p> : null}
          <ul className="space-y-2">
            {files.map((path) => (
              <li key={path} className="flex flex-wrap items-center gap-2 rounded-md border border-line p-2">
                <span className="min-w-0 flex-1 break-all text-sm">{path.slice(slot.folder.length + 1)}</span>
                <a href={publicUrl(path)} target="_blank" rel="noopener noreferrer" className="text-sm underline">{tr("เปิดดู")}</a>
                <button type="button" disabled={disabled || path === value} className={btnSecondary}
                  onClick={() => { onSelect(path); setOpen(false); }}>
                  {path === value ? tr("ใช้อยู่") : tr("เลือกไฟล์นี้")}
                </button>
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <button type="button" disabled={loading || offset === 0} className={btnSecondary}
              onClick={() => void load(query, Math.max(0, offset - PAGE_SIZE))}>{tr("ก่อนหน้า")}</button>
            <button type="button" disabled={loading || !more} className={btnSecondary}
              onClick={() => void load(query, offset + PAGE_SIZE)}>{tr("ถัดไป")}</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
