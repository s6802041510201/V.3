"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import ReorderList from "@/components/admin/ReorderList";
import { badgeClass, btnDangerOutline, btnPrimary, btnSecondary, cardClass, inputClass, labelClass } from "@/components/ui/styles";

import { useI18n } from "@/lib/i18n/client";
import { trNow, tx } from "@/lib/i18n/tr";
export type PlaylistMedia = {
  id: string;
  episode_no: number;
  title: string;
  status: "draft" | "scheduled" | "published";
  deleted_at: string | null;
};

export type Playlist = {
  id: string;
  name: string;
  is_home: boolean;
  items: PlaylistMedia[];
};

const stateName: Record<PlaylistMedia["status"], string> = {
  draft: tx("ฉบับร่าง"),
  scheduled: tx("ตั้งเวลา"),
  published: tx("เผยแพร่"),
};

type Props = { playlists: Playlist[]; media: PlaylistMedia[] };

async function requestJson(url: string, method: string, body?: unknown) {
  const response = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || trNow("ทำรายการไม่สำเร็จ กรุณาลองอีกครั้ง"));
  return result;
}

export default function PlaylistManager({ playlists, media }: Props) {
  const { tr } = useI18n();
  const router = useRouter();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function createPlaylist(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await requestJson("/api/admin/playlists", "POST", { name });
      setName("");
      setNotice(tr("สร้าง Playlist แล้ว"));
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : tr("สร้าง Playlist ไม่สำเร็จ"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={createPlaylist} className={`${cardClass} grid gap-3 p-5 sm:grid-cols-[1fr_auto] sm:items-end`}>
        <div>
          <label htmlFor="new-playlist-name" className={labelClass}>{tr("สร้าง Playlist ใหม่")}</label>
          <input
            id="new-playlist-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={100}
            required
            className={inputClass}
            placeholder={tr("เช่น ปฐมนิเทศ 2570")}
          />
        </div>
        <button type="submit" disabled={busy} className={btnPrimary}>{tr("+ สร้าง Playlist")}</button>
      </form>

      {error ? <p role="alert" className="rounded-md bg-red/10 px-4 py-3 text-sm text-red-strong">{error}</p> : null}
      {notice ? <p role="status" className="rounded-md bg-teal/10 px-4 py-3 text-sm text-teal-strong">{notice}</p> : null}

      {playlists.length === 0 ? (
        <p className={`${cardClass} p-8 text-center text-muted`}>{tr("ยังไม่มี Playlist สร้างชุดแรกได้จากแบบฟอร์มด้านบน")}</p>
      ) : (
        <div className="space-y-5">
          {playlists.map((playlist) => (
            <PlaylistCard key={JSON.stringify(playlist)} playlist={playlist} media={media} onRefresh={() => router.refresh()} />
          ))}
        </div>
      )}
    </div>
  );
}

function PlaylistCard({ playlist, media, onRefresh }: { playlist: Playlist; media: PlaylistMedia[]; onRefresh: () => void }) {
  const { tr } = useI18n();
  const [name, setName] = useState(playlist.name);
  const [items, setItems] = useState(playlist.items);
  const [addId, setAddId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const selectedIds = useMemo(() => new Set(items.map((item) => item.id)), [items]);
  const available = media.filter((item) => !selectedIds.has(item.id));

  async function act(action: () => Promise<void>, successMessage: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      setNotice(successMessage);
      onRefresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : tr("ทำรายการไม่สำเร็จ"));
    } finally {
      setBusy(false);
    }
  }

  function saveName() {
    return act(
      () => requestJson(`/api/admin/playlists/${playlist.id}`, "PATCH", { name }).then(() => undefined),
      tr("บันทึกชื่อ Playlist แล้ว"),
    );
  }

  function setAsHome() {
    return act(
      () => requestJson(`/api/admin/playlists/${playlist.id}`, "PATCH", { is_home: true }).then(() => undefined),
      tr("เปลี่ยน Playlist หน้าแรกแล้ว"),
    );
  }

  function saveItems() {
    return act(
      () => requestJson(`/api/admin/playlists/${playlist.id}/items`, "PUT", { media_ids: items.map((item) => item.id) }).then(() => undefined),
      tr("บันทึกรายการและลำดับหัวข้อแล้ว"),
    );
  }

  function deletePlaylist() {
    if (!window.confirm(tr("ต้องการลบ Playlist “{name}” หรือไม่? รายการหัวข้อในชุดนี้จะถูกนำออกด้วย", { name: playlist.name }))) return;
    void act(
      () => requestJson(`/api/admin/playlists/${playlist.id}`, "DELETE").then(() => undefined),
      tr("ลบ Playlist แล้ว"),
    );
  }

  return (
    <section className={`${cardClass} overflow-hidden`} aria-labelledby={`playlist-${playlist.id}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 card-head px-5 py-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id={`playlist-${playlist.id}`} className="font-heading text-xl">{playlist.name}</h2>
          {playlist.is_home ? <span className={`${badgeClass} bg-teal/10 text-teal-strong`}>{tr("แสดงหน้าแรก")}</span> : null}
        </div>
        <button type="button" onClick={deletePlaylist} disabled={busy || playlist.is_home} className={btnDangerOutline}>
          {tr("ลบ Playlist")}
        </button>
      </div>

      <div className="space-y-5 p-5">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <div>
            <label htmlFor={`name-${playlist.id}`} className={labelClass}>{tr("ชื่อ Playlist")}</label>
            <input id={`name-${playlist.id}`} value={name} maxLength={100} onChange={(event) => setName(event.target.value)} className={inputClass} />
          </div>
          <button type="button" onClick={saveName} disabled={busy || name.trim() === playlist.name} className={btnSecondary}>{tr("บันทึกชื่อ")}</button>
        </div>

        {!playlist.is_home ? (
          <div className="rounded-md bg-canvas p-4">
            <p className="mb-3 text-sm text-muted">{tr("เลือกชุดนี้เป็น Playlist ที่หน้าแรกจะแสดง")}</p>
            <button type="button" onClick={setAsHome} disabled={busy} className={btnSecondary}>{tr("ตั้งเป็น Playlist หน้าแรก")}</button>
          </div>
        ) : null}

        <div>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h3 className="font-semibold text-navy">{tr("รายการหัวข้อตามลำดับ")}</h3>
              <p className="text-sm text-muted">{tr("หัวข้อที่ยังไม่เผยแพร่จะไม่แสดงต่อผู้เข้าชม แม้อยู่ใน Playlist หน้าแรก")}</p>
            </div>
            <span className="text-sm text-muted">{tr("{length} หัวข้อ", { length: items.length })}</span>
          </div>

          {items.length === 0 ? <p className="mb-3 rounded-md bg-canvas px-4 py-5 text-center text-muted">{tr("ยังไม่มีหัวข้อใน Playlist นี้")}</p> : null}
          <ReorderList
            items={items}
            getKey={(item) => item.id}
            onChange={setItems}
            label={(index) => tr("หัวข้อ {v1}", { v1: index + 1 })}
          >
            {(item, index) => (
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-line bg-surface px-3 py-2">
                <span className="w-8 font-heading text-lg text-navy">{index + 1}</span>
                <span className="min-w-0 flex-1 font-medium text-ink">{item.episode_no}. {item.title}</span>
                <span className={`${badgeClass} bg-tint text-navy`}>{tr(stateName[item.status])}</span>
                <button
                  type="button"
                  onClick={() => setItems((current) => current.filter((candidate) => candidate.id !== item.id))}
                  className="min-h-10 rounded-md px-3 text-sm text-red-strong hover:bg-red/10"
                  aria-label={tr("นำ {title} ออกจาก Playlist", { title: item.title })}
                >
                  {tr("นำออก")}
                </button>
              </div>
            )}
          </ReorderList>

          <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]">
            <select value={addId} onChange={(event) => setAddId(event.target.value)} className={inputClass} aria-label={tr("เลือกหัวข้อเพื่อเพิ่มใน Playlist")}>
              <option value="">{tr("เลือกหัวข้อเพื่อเพิ่ม")}</option>
              {available.map((item) => (
                <option key={item.id} value={item.id}>{item.episode_no}. {item.title} · {tr(stateName[item.status])}</option>
              ))}
            </select>
            <button
              type="button"
              disabled={!addId}
              onClick={() => {
                const item = available.find((candidate) => candidate.id === addId);
                if (item) setItems((current) => [...current, item]);
                setAddId("");
              }}
              className={btnSecondary}
            >
              {tr("เพิ่มหัวข้อ")}
            </button>
          </div>
        </div>

        {error ? <p role="alert" className="rounded-md bg-red/10 px-4 py-3 text-sm text-red-strong">{error}</p> : null}
        {notice ? <p role="status" className="rounded-md bg-teal/10 px-4 py-3 text-sm text-teal-strong">{notice}</p> : null}

        <div className="flex justify-end border-t border-line pt-4">
          <button type="button" onClick={saveItems} disabled={busy} className={btnPrimary}>{tr("บันทึกลำดับหัวข้อ")}</button>
        </div>
      </div>
    </section>
  );
}
