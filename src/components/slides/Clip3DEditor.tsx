"use client";

// หน้าฟอร์มแก้คลิป 3D: แก้คำ ซับ รูปหน้าเว็บ เสียง และดนตรี โดยไม่ต้องเขียนโค้ด
import { useCallback, useEffect, useId, useRef, useState } from "react";
import SaveBar, { type Latest, type Topic } from "@/components/slides/SaveBar";
import { btnDangerOutline, btnDangerText, btnPrimary, btnSecondary, btnSmall, cardClass, hintClass, inputClass, labelClass } from "@/components/ui/styles";
import { clip3dApi, downloadBlob, type Clip3DApi, type Clip3DJob, type Clip3DPicture, type Clip3DScene, type Clip3DSettings, type Clip3DText, type Clip3DTextKind } from "@/lib/clip3d";
import { clipUrl, gunzip, toSourceHtml } from "@/lib/clip-file";
import { CLIP_BUCKET, TEMPLATE_URL } from "@/lib/clips";
import { useI18n } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import { tx } from "@/lib/i18n/tr";

const MAX_IMAGE = 10 * 1024 * 1024;
const MAX_AUDIO = 10 * 1024 * 1024;
const fileLabel = "cursor-pointer focus-within:outline-3 focus-within:outline-peri-strong";

const KIND: Record<Clip3DTextKind, string> = {
  chapter: tx("ชื่อบท (ป้ายมุมซ้ายบน)"),
  title: tx("ตัวหนังสือใหญ่"),
  stepNo: tx("เลขขั้นตอน"),
  step: tx("ข้อความขั้นตอน"),
  cardTop: tx("การ์ด บรรทัดบน"),
  cardBottom: tx("การ์ด บรรทัดล่าง"),
  label: tx("ป้ายข้อความ"),
  boardTitle: tx("หัวเช็กลิสต์"),
  boardRow: tx("รายการในเช็กลิสต์"),
  mailCard: tx("ข้อความบนการ์ดอีเมล"),
  phone: tx("ข้อความบนจอมือถือ"),
  typing: tx("ข้อความตัวอย่างในช่องกรอก"),
};

type Tab = "scene" | "pictures" | "sound" | "files";
type Snapshot = { scenes: Clip3DScene[]; pictures: Clip3DPicture[]; settings: Clip3DSettings; total: number };
const snapshot = (api: Clip3DApi): Snapshot => ({ scenes: api.scenes(), pictures: api.pictures(), settings: api.settings(), total: api.total() });
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

/** ช่องกรอกที่รอพิมพ์เสร็จก่อนส่งเข้าคลิป (วาดฉาก 3D ใหม่ทุกตัวอักษรจะหน่วง) */
function useDraft(value: string, commit: (v: string) => void) {
  const [draft, setDraft] = useState<string | null>(null);
  const pending = useRef<{ timer: ReturnType<typeof setTimeout>; value: string } | null>(null);
  const send = useRef(commit);
  useEffect(() => {
    send.current = commit;
  });
  const flush = useCallback(() => {
    const p = pending.current;
    if (!p) return;
    clearTimeout(p.timer);
    pending.current = null;
    send.current(p.value);
  }, []);
  useEffect(() => flush, [flush]);
  return {
    value: draft ?? value,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (pending.current) clearTimeout(pending.current.timer);
      setDraft(e.target.value);
      pending.current = { value: e.target.value, timer: setTimeout(flush, 450) };
    },
    onBlur: () => {
      flush();
      setDraft(null);
    },
  };
}

function Field({ label, value, onCommit, maxLength = 120, hideLabel }: { label: string; value: string; onCommit: (v: string) => void; maxLength?: number; hideLabel?: boolean }) {
  const id = useId();
  const draft = useDraft(value, onCommit);
  return (
    <div className={hideLabel ? "mt-2" : "mt-3"}>
      <label className={hideLabel ? "sr-only" : labelClass} htmlFor={id}>
        {label}
      </label>
      <input id={id} className={inputClass} maxLength={maxLength} {...draft} />
    </div>
  );
}

function Subtitles({ value, onCommit }: { value: string[]; onCommit: (v: string[]) => void }) {
  const { tr } = useI18n();
  const id = useId();
  const draft = useDraft(value.join("\n"), (v) => onCommit(v.split("\n")));
  return (
    <div className="mt-5">
      <label className={labelClass} htmlFor={id}>
        {tr("ซับไตเติล (บรรทัดละหนึ่งประโยค)")}
      </label>
      <textarea id={id} className={inputClass} rows={4} maxLength={600} {...draft} />
    </div>
  );
}

function PickFile({ label, accept, className = btnSecondary, onFile, disabled }: { label: string; accept: string; className?: string; onFile: (file: File) => void; disabled?: boolean }) {
  return (
    <label className={`${className} ${fileLabel} ${disabled ? "pointer-events-none opacity-60" : ""}`}>
      {label}
      <input
        type="file"
        accept={accept}
        className="sr-only"
        disabled={disabled}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onFile(file);
        }}
      />
    </label>
  );
}

export default function Clip3DEditor({ topic, latest }: { topic: Topic; latest: Latest }) {
  const clip = latest.clip;
  const { tr } = useI18n();
  const frame = useRef<HTMLIFrameElement>(null);
  const [api, setApi] = useState<Clip3DApi | null>(null);
  const [data, setData] = useState<Snapshot | null>(null);
  const [failed, setFailed] = useState(false);
  const [height, setHeight] = useState(0);
  const [tab, setTab] = useState<Tab>("scene");
  const [n, setN] = useState(2);
  const [onScreen, setOnScreen] = useState(2);
  const [version, setVersion] = useState(0); // เปลี่ยนเมื่อค่าถูกแทนทั้งชุด เพื่อให้ช่องกรอกเริ่มใหม่
  const [fitting, setFitting] = useState(false);
  const [full, setFull] = useState(false); // เต็มจอบน iPhone (เบราว์เซอร์ไม่มีโหมดเต็มจอให้กรอบ)
  const [away, setAway] = useState(false); // เลื่อนลงไปแก้จนมองไม่เห็นจอคลิป
  const player = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; bad: boolean } | null>(null);
  const [job, setJob] = useState<Clip3DJob | null>(null);
  const [making, setMaking] = useState(false);

  // โหลดต้นฉบับ (ไฟล์ที่อัปโหลด หรือคลิป ICIT ต้นแบบ) แล้วใส่รหัสคลิป เพื่อให้งานแก้ของแต่ละคลิปเก็บแยกกัน
  // คลิป ICIT ตัวแรกเปิดไฟล์ตรง ๆ งานที่เคยแก้ค้างไว้จะได้ยังอยู่
  const { id, builtin, source_path: source } = clip;
  useEffect(() => {
    if (builtin) return;
    let url = "";
    let cancelled = false;
    (async () => {
      let html: string;
      if (source) {
        const file = await createClient().storage.from(CLIP_BUCKET).download(source);
        if (file.error) throw file.error;
        html = await (await gunzip(file.data)).text();
      } else {
        const res = await fetch(TEMPLATE_URL);
        if (!res.ok || res.redirected) throw new Error();
        html = await res.text();
      }
      if (cancelled || !frame.current) return;
      url = clipUrl(toSourceHtml(html, id));
      frame.current.src = url;
    })().catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
      URL.revokeObjectURL(url);
    };
  }, [id, builtin, source]);

  // รอให้คลิปในกรอบโหลดเสร็จ แล้วต่อสายกับช่องกรอก
  useEffect(() => {
    let cancelled = false;
    let resize: ResizeObserver | undefined;
    let connected: Clip3DApi | null = null;
    const deadline = Date.now() + 180_000;
    async function connect() {
      const found = clip3dApi(frame.current);
      if (!found) {
        if (cancelled) return;
        if (Date.now() > deadline) setFailed(true);
        else setTimeout(connect, 200);
        return;
      }
      try {
        await found.ready;
        if (cancelled) return;
        connected = found;
        found.listen({
          state: (s) => setOnScreen(s.scene),
          job: setJob,
          fit: () => {
            setFitting(false);
            setData(snapshot(found));
          },
          full: setFull,
        });
        const main = frame.current?.contentDocument?.querySelector("main");
        if (main) {
          resize = new ResizeObserver(() => setHeight(main.getBoundingClientRect().height));
          resize.observe(main);
        }
        setApi(found);
        setData(snapshot(found));
        found.show(2);
      } catch {
        if (!cancelled) setFailed(true);
      }
    }
    connect();
    return () => {
      cancelled = true;
      resize?.disconnect();
      connected?.listen({});
    };
  }, []);

  // มือถือ: ช่องกรอกอยู่ใต้จอคลิป เมื่อเลื่อนลงไปแล้วให้มีปุ่มกลับไปดูผล
  useEffect(() => {
    if (!player.current) return;
    const seen = new IntersectionObserver(([e]) => setAway(!e.isIntersecting && e.boundingClientRect.top < 0), { threshold: 0.15 });
    seen.observe(player.current);
    return () => seen.disconnect();
  }, []);

  // เต็มจอ: ล็อกหน้าด้านหลังไม่ให้เลื่อน
  useEffect(() => {
    if (!full) return;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [full]);

  // เตือนก่อนปิดหน้าระหว่างสร้างวิดีโอ
  useEffect(() => {
    if (!making) return;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stay);
    return () => window.removeEventListener("beforeunload", stay);
  }, [making]);

  const say = (text: string, bad = false) => setNotice(text ? { text, bad } : null);

  /** แก้แล้วอ่านค่าจากคลิปกลับมาแสดง (คลิปเป็นที่เก็บค่าจริงที่เดียว) */
  function edit(change: (a: Clip3DApi) => void) {
    if (!api) return;
    try {
      change(api);
      say("");
    } catch {
      say(tr("แก้ส่วนนี้ไม่สำเร็จ ลองอีกครั้ง"), true);
    }
    setData(snapshot(api));
  }

  async function run(work: (a: Clip3DApi) => Promise<string>, message?: string) {
    if (!api) return;
    setBusy(true);
    say(message ?? "");
    try {
      say(await work(api));
    } catch (e) {
      // ข้อผิดพลาดมาจากหน้าคลิปในกรอบ จึงใช้ instanceof Error ไม่ได้
      say((e as { message?: string } | null)?.message || tr("แก้ส่วนนี้ไม่สำเร็จ ลองอีกครั้ง"), true);
    }
    setData(snapshot(api));
    setBusy(false);
  }

  function select(next: number) {
    setN(next);
    setTab("scene");
    say("");
    api?.show(next);
  }

  function openFit(key: string, scene: number) {
    if (!api) return;
    setFitting(true);
    api.fit(key, scene);
  }

  function changePicture(key: string, file: File) {
    if (!file.type.startsWith("image/") || file.size > MAX_IMAGE) return say(tr("ใช้ได้เฉพาะไฟล์รูปขนาดไม่เกิน 10 MB"), true);
    run(async (a) => {
      const r = await a.setPicture(key, file);
      if (r.sensitive) return tr("เปลี่ยนรูปแล้ว ถ้าในรูปมีชื่อ อีเมล รหัส หรือ QR Code จริง กดปรับกรอบ แล้วกด “ปิดข้อมูลส่วนตัว” ลากทับก่อน");
      return r.small ? tr("เปลี่ยนรูปแล้ว แต่รูปนี้เล็ก อาจไม่คม ลองแคปแบบเต็มจอคอม") : tr("เปลี่ยนรูปแล้ว ถ้ากรอบเน้นไม่ตรงจุด กดปรับกรอบแล้วลากได้เลย");
    }, tr("กำลังใส่รูป…"));
  }

  const resetPicture = (key: string) =>
    run(async (a) => {
      await a.resetPicture(key);
      return tr("คืนรูปเดิมแล้ว");
    });

  async function download(tall: boolean) {
    if (!api) return;
    setMaking(true);
    say("");
    const made = await api.makeClip(tall).catch(() => null);
    setMaking(false);
    if (made) {
      downloadBlob(made.blob, made.name);
      say(tr("ส่งไฟล์ {name} ลงเครื่องแล้ว ดูได้ในโฟลเดอร์ดาวน์โหลด", { name: made.name }));
    }
  }

  const scene = data?.scenes[n - 1];
  const locked = busy || making;
  const cover = fitting || full;
  const tabs: [Tab, string][] = [
    ["scene", tr("แก้ทีละฉาก")],
    ["pictures", tr("รูปหน้าเว็บทั้งหมด")],
    ["sound", tr("เสียงทั้งคลิป")],
    ["files", tr("ดาวน์โหลด")],
  ];

  return (
    <>
      <SaveBar
        topic={topic}
        latest={latest}
        api={api}
        doc={() => frame.current?.contentDocument}
        locked={locked}
        onBusy={setBusy}
        onReplaced={() => {
          if (api) setData(snapshot(api));
          setVersion((v) => v + 1);
        }}
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        {/* ตอนปรับกรอบหรือเต็มจอ จอคลิปขยายเต็มหน้า ต้องอยู่เหนือทุกอย่างในหน้า */}
        <div ref={player} className={cover ? "relative z-[60]" : "min-w-0 scroll-mt-3 xl:sticky xl:top-4"}>
          <div className={cover ? "fixed inset-0 z-[60] bg-[#0c1326]" : `${cardClass} relative overflow-hidden bg-[#111a30]`}>
            <iframe
              ref={frame}
              src={builtin ? `${TEMPLATE_URL}?embed` : undefined}
              title={tr("จอคลิปที่กำลังแก้")}
              allow="autoplay; fullscreen"
              className={`block w-full border-0 ${cover ? "h-full" : height ? "" : "aspect-[16/10]"}`}
              style={cover || !height ? undefined : { height }}
            />
          </div>
          {scene && onScreen !== n && tab === "scene" ? (
            <button type="button" className={`${btnSmall} mt-3`} disabled={making} onClick={() => select(onScreen)}>
              {tr("แก้ฉากที่เห็นบนจอ (ฉาก {n})", { n: onScreen })}
            </button>
          ) : null}
        </div>

        {away && !cover ? (
          <button
            type="button"
            onClick={() => player.current?.scrollIntoView({ block: "start" })}
            className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 inline-flex min-h-12 items-center rounded-full bg-brand px-5 font-semibold text-white shadow-lg ring-2 ring-white/70 xl:hidden"
          >
            ↑ {tr("ดูคลิป")}
          </button>
        ) : null}

        <div className={`${cardClass} min-w-0 p-4 sm:p-5`}>
          {failed ? (
            <p role="alert">{tr("เปิดคลิป 3D ไม่สำเร็จ ลองรีเฟรชหน้า")}</p>
          ) : !data || !scene || !api ? (
            <p role="status">{tr("กำลังเปิดคลิป 3D ครั้งแรกอาจใช้เวลาสักครู่…")}</p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap" role="group" aria-label={tr("เลือกส่วนที่จะแก้")}>
                {tabs.map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={tab === key}
                    onClick={() => setTab(key)}
                    className={`${btnSmall} max-sm:!px-2 max-sm:leading-snug ${tab === key ? "!border-navy !bg-brand !text-white" : ""}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p className={hintClass}>{tr("บันทึกอัตโนมัติในเบราว์เซอร์นี้")}</p>
              <div role="status">
                {notice ? <p className={`mt-2 rounded-md border p-3 text-sm ${notice.bad ? "border-red-strong/50 text-red-strong" : "border-line-strong text-ink"}`}>{notice.text}</p> : null}
              </div>

              <fieldset disabled={locked} className="min-w-0">
                {tab === "scene" ? (
                  <>
                    <ScenePicker scenes={data.scenes} n={n} onSelect={select} onPlay={() => api.play(n)} />
                    <SceneForm
                      key={`${version}-${n}`}
                      scene={scene}
                      edit={edit}
                      run={run}
                      say={say}
                      onPicture={changePicture}
                      onResetPicture={resetPicture}
                      onFit={openFit}
                      onReplaced={() => setVersion((v) => v + 1)}
                    />
                  </>
                ) : null}
                {tab === "pictures" ? (
                  <>
                    <p className={hintClass}>{tr("หน้าเว็บเปลี่ยนหน้าตาเมื่อไร แคปหน้าจอใหม่แบบเต็มจอคอมแล้วเลือกมาแทน เปลี่ยนครั้งเดียวจะเปลี่ยนให้ทุกฉากที่ใช้รูปนั้น")}</p>
                    <ul className="mt-3 divide-y divide-line">
                      {data.pictures.map((p) => (
                        <PictureRow key={p.key} picture={p} onPicture={changePicture} onReset={resetPicture} onFit={() => openFit(p.key, 0)} />
                      ))}
                    </ul>
                  </>
                ) : null}
              </fieldset>
              {tab === "sound" || tab === "files" ? (
                <ClipForm
                  part={tab}
                  key={version}
                  data={data}
                  locked={locked}
                  making={making}
                  job={job}
                  edit={edit}
                  run={run}
                  onDownload={download}
                  onStop={() => api.stopClip()}
                  onReplaced={() => setVersion((v) => v + 1)}
                  name={id.slice(0, 8)}
                />
              ) : null}
            </>
          )}
        </div>
      </div>
    </>
  );
}

function ScenePicker({ scenes, n, onSelect, onPlay }: { scenes: Clip3DScene[]; n: number; onSelect: (n: number) => void; onPlay: () => void }) {
  const { tr } = useI18n();
  const id = useId();
  const chapters = [...new Set(scenes.map((s) => s.chapter))];
  const current = scenes[n - 1];
  return (
    <div className="mt-4">
      <label className={labelClass} htmlFor={id}>
        {tr("เลือกฉากที่จะแก้")}
      </label>
      <select id={id} className={inputClass} value={n} onChange={(e) => onSelect(Number(e.target.value))}>
        {chapters.map((chapter) => (
          <optgroup key={chapter} label={chapter}>
            {scenes
              .filter((s) => s.chapter === chapter)
              .map((s) => (
                <option key={s.n} value={s.n}>
                  {`${s.n}. ${s.title}${s.hidden ? ` (${tr("ซ่อนอยู่")})` : s.edited ? ` (${tr("แก้แล้ว")})` : ""}`}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" className={btnSmall} disabled={n === 1} onClick={() => onSelect(n - 1)}>
          {tr("ฉากก่อน")}
        </button>
        <button type="button" className={btnSmall} disabled={n === scenes.length} onClick={() => onSelect(n + 1)}>
          {tr("ฉากถัดไป")}
        </button>
        <button type="button" className={btnSmall} disabled={current.hidden} onClick={onPlay}>
          {tr("เล่นฉากนี้")}
        </button>
        <span className="text-sm text-muted">
          {tr("ฉาก {n} จาก {total}", { n, total: scenes.length })}
          {current.hidden ? "" : ` · ${clock(current.start)} · ${tr("{sec} วินาที", { sec: current.seconds.toFixed(1) })}`}
        </span>
      </div>
    </div>
  );
}

type Edit = (change: (a: Clip3DApi) => void) => void;
type Run = (work: (a: Clip3DApi) => Promise<string>, message?: string) => Promise<void>;

function SceneForm({
  scene,
  edit,
  run,
  say,
  onPicture,
  onResetPicture,
  onFit,
  onReplaced,
}: {
  scene: Clip3DScene;
  edit: Edit;
  run: Run;
  say: (text: string, bad?: boolean) => void;
  onPicture: (key: string, file: File) => void;
  onResetPicture: (key: string) => void;
  onFit: (key: string, scene: number) => void;
  onReplaced: () => void;
}) {
  const { tr } = useI18n();
  const [confirmReset, setConfirmReset] = useState(false);
  const n = scene.n;
  // ข้อความของชิ้นเดียวกันอยู่ด้วยกัน และไม่พูดชื่อช่องซ้ำเมื่อเป็นชนิดเดียวกันติดกัน
  const groups: Clip3DText[][] = [];
  for (const t of scene.texts) {
    const last = groups.at(-1);
    if (last && last[0].group === t.group) last.push(t);
    else groups.push([t]);
  }

  return (
    <div>
      {groups.length ? (
        <fieldset className="mt-5">
          <legend className="text-base font-semibold text-navy">{tr("ข้อความบนจอ")}</legend>
          {groups.map((group) => (
            <div key={group[0].group} className="mt-3 border-l-[3px] border-line-strong pl-3">
              {group.map((t, i) => {
                const same = group.filter((q) => q.kind === t.kind);
                const repeat = i > 0 && group[i - 1].kind === t.kind;
                const label = repeat ? `${tr(KIND[t.kind])} ${same.indexOf(t) + 1}` : tr(KIND[t.kind]);
                return <Field key={t.id} label={label} hideLabel={repeat} value={t.value} onCommit={(v) => edit((a) => a.setText(n, t.id, v))} />;
              })}
            </div>
          ))}
        </fieldset>
      ) : null}

      <Subtitles value={scene.subtitles} onCommit={(lines) => edit((a) => a.setSubtitles(n, lines))} />
      <VoiceForm scene={scene} run={run} say={say} />

      {scene.pages.length ? (
        <fieldset className="mt-6">
          <legend className="text-base font-semibold text-navy">{tr("รูปหน้าเว็บในฉากนี้")}</legend>
          <ul className="divide-y divide-line">
            {scene.pages.map((p) => (
              <PictureRow key={p.key} picture={p} scene={n} onPicture={onPicture} onReset={onResetPicture} onFit={() => onFit(p.key, n)}>
                {p.url ? <Field label={tr("ที่อยู่เว็บบนจอ")} value={p.url} maxLength={80} onCommit={(v) => edit((a) => a.setPageUrl(n, p.key, v))} /> : null}
              </PictureRow>
            ))}
          </ul>
        </fieldset>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <button type="button" className={btnSmall} onClick={() => edit((a) => a.setHidden(n, !scene.hidden))}>
          {scene.hidden ? tr("นำฉากนี้กลับมา") : tr("ซ่อนฉากนี้ออกจากคลิป")}
        </button>
        {confirmReset ? (
          <>
            <button
              type="button"
              className={btnDangerOutline}
              onClick={async () => {
                setConfirmReset(false);
                await run(async (a) => {
                  await a.resetScene(n);
                  return tr("คืนค่าฉาก {n} แล้ว", { n });
                });
                onReplaced();
              }}
            >
              {tr("ยืนยัน: คืนค่าฉากนี้")}
            </button>
            <button type="button" className={btnSecondary} onClick={() => setConfirmReset(false)}>
              {tr("ยกเลิก")}
            </button>
          </>
        ) : scene.edited ? (
          <button type="button" className={btnDangerText} onClick={() => setConfirmReset(true)}>
            {tr("คืนค่าฉากนี้")}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function PictureRow({
  picture: p,
  scene,
  onPicture,
  onReset,
  onFit,
  children,
}: {
  picture: Clip3DPicture;
  scene?: number;
  onPicture: (key: string, file: File) => void;
  onReset: (key: string) => void;
  onFit: () => void;
  children?: React.ReactNode;
}) {
  const { tr } = useI18n();
  const others = p.usedIn.filter((k) => k !== scene);
  return (
    <li className="py-4">
      <div className="flex gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- รูปเป็น data URL จากในคลิป */}
        <img src={p.src} alt="" className="h-20 w-32 shrink-0 rounded border border-line object-cover object-top" />
        <div className="min-w-0">
          <p className="font-semibold text-ink">
            {p.name}
            {p.changed ? <span className="font-normal text-muted"> ({tr("เปลี่ยนแล้ว")})</span> : null}
          </p>
          {others.length ? <p className="text-sm text-muted">{scene ? tr("ใช้ในฉาก {list} ด้วย", { list: others.join(", ") }) : tr("ใช้ในฉาก {list}", { list: others.join(", ") })}</p> : null}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <PickFile label={tr("เปลี่ยนรูป")} accept="image/*" className={btnSmall} onFile={(file) => onPicture(p.key, file)} />
        <button type="button" className={btnSmall} onClick={onFit}>
          {tr("ปรับกรอบบนรูป")}
        </button>
        {p.changed ? (
          <button type="button" className={btnDangerText} onClick={() => onReset(p.key)}>
            {tr("คืนรูปเดิม")}
          </button>
        ) : null}
      </div>
      {children}
    </li>
  );
}

function VoiceForm({ scene, run, say }: { scene: Clip3DScene; run: Run; say: (text: string, bad?: boolean) => void }) {
  const { tr } = useI18n();
  const [recording, setRecording] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const n = scene.n;

  // ออกจากฉากระหว่างอัด: หยุดไมค์ (เสียงที่อัดแล้วจะถูกบันทึกให้ฉากเดิม)
  useEffect(
    () => () => {
      if (recorder.current?.state === "recording") recorder.current.stop();
    },
    [],
  );

  function apply(voice: Blob | "none" | null) {
    if (voice instanceof Blob && voice.size > MAX_AUDIO) return say(tr("ใช้ได้เฉพาะไฟล์เสียงขนาดไม่เกิน 10 MB"), true);
    run(async (a) => {
      const kept = await a.setVoice(n, voice);
      if (!kept) throw new Error(tr("บันทึกไม่สำเร็จ ที่เก็บของเบราว์เซอร์อาจเต็ม"));
      if (voice === null) return tr("คืนเสียงเดิมแล้ว");
      return voice === "none" ? tr("เอาเสียงพูดของฉากนี้ออกแล้ว") : tr("ใช้เสียงใหม่แล้ว ความยาวฉากและซับปรับตามเสียงให้เอง");
    }, tr("กำลังเตรียมเสียง…"));
  }

  async function record() {
    say("");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return say(tr("ใช้ไมโครโฟนไม่ได้ ตรวจว่าเสียบไมค์และอนุญาตให้เว็บใช้ไมค์แล้ว"), true);
    }
    const chunks: Blob[] = [];
    const r = new MediaRecorder(stream);
    r.ondataavailable = (e) => chunks.push(e.data);
    r.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      setRecording(false);
      apply(new Blob(chunks, { type: r.mimeType }));
    };
    r.start();
    recorder.current = r;
    setRecording(true);
  }

  return (
    <fieldset className="mt-5">
      <legend className={labelClass}>{tr("เสียงพากย์")}</legend>
      {scene.voice.src ? <audio controls src={scene.voice.src} className="w-full" /> : <p className={hintClass}>{tr("ฉากนี้ไม่มีเสียง")}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {recording ? (
          <button type="button" className={btnDangerOutline} onClick={() => recorder.current?.stop()}>
            ● {tr("หยุดอัดและใช้เสียงนี้")}
          </button>
        ) : (
          <button type="button" className={btnSmall} onClick={record}>
            {tr("อัดเสียงใหม่")}
          </button>
        )}
        <PickFile label={tr("อัปโหลดเสียง")} accept="audio/*" className={btnSmall} disabled={recording} onFile={apply} />
        {scene.voice.changed ? (
          <button type="button" className={btnDangerText} disabled={recording} onClick={() => apply(null)}>
            {tr("คืนเสียงเดิม")}
          </button>
        ) : (
          <button type="button" className={btnDangerText} disabled={recording} onClick={() => apply("none")}>
            {tr("เอาเสียงออก")}
          </button>
        )}
      </div>
      <p className={hintClass}>{tr("ถ้าแก้คำในซับ ให้อัดเสียงใหม่ด้วย เสียงเดิมจะไม่เปลี่ยนตาม")}</p>
    </fieldset>
  );
}

function ClipForm({
  data,
  locked,
  making,
  job,
  edit,
  run,
  onDownload,
  onStop,
  onReplaced,
  name: slug,
  part,
}: {
  name: string;
  part: "sound" | "files";
  data: Snapshot;
  locked: boolean;
  making: boolean;
  job: Clip3DJob | null;
  edit: Edit;
  run: Run;
  onDownload: (tall: boolean) => void;
  onStop: () => void;
  onReplaced: () => void;
}) {
  const { tr } = useI18n();
  const [confirmReset, setConfirmReset] = useState(false);
  const edited = data.scenes.filter((s) => s.edited).length;
  const sliders: [keyof Clip3DSettings, string, number, number, number][] = [
    ["music", tr("ความดังดนตรี"), 0, 1, 0.05],
    ["voice", tr("ความดังเสียงพากย์"), 0, 1.5, 0.05],
    ["sfx", tr("ความดังเสียงประกอบ"), 0, 1.5, 0.05],
    ["speed", tr("ความเร็วทั้งคลิป"), 0.9, 1.4, 0.02],
  ];

  async function save(kind: "html" | "project") {
    await run(async (a) => {
      const name = kind === "html" ? `clip_${slug}.html` : `clip_${slug}_project.json`;
      downloadBlob(kind === "html" ? a.html() : a.saveProject(), name);
      return tr("ส่งไฟล์ {name} ลงเครื่องแล้ว ดูได้ในโฟลเดอร์ดาวน์โหลด", { name });
    });
  }

  if (part === "sound") {
    return (
      <div>
        <fieldset disabled={locked} className="mt-5">
          <legend className="text-base font-semibold text-navy">{tr("เสียงและความเร็ว")}</legend>
          {sliders.map(([key, label, min, max, step]) => (
            <label key={key} className="mt-3 block">
              <span className={labelClass}>
                {label} <span className="font-normal text-muted">{Math.round(data.settings[key] * 100)}%</span>
              </span>
              <input type="range" className="w-full accent-navy" min={min} max={max} step={step} value={data.settings[key]} onChange={(e) => edit((a) => a.setSetting(key, Number(e.target.value)))} />
            </label>
          ))}
          <p className={hintClass}>{tr("คลิปตอนนี้ยาว {time} นาที", { time: clock(data.total) })}</p>
        </fieldset>

        <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          {confirmReset ? (
            <>
              <button
                type="button"
                className={btnDangerOutline}
                disabled={locked}
                onClick={async () => {
                  setConfirmReset(false);
                  await run(async (a) => {
                    await a.resetAll();
                    return tr("คืนค่าทั้งคลิปแล้ว");
                  });
                  onReplaced();
                }}
              >
                {tr("ยืนยัน: ลบที่แก้ไว้ทั้งหมด")}
              </button>
              <button type="button" className={btnSecondary} onClick={() => setConfirmReset(false)}>
                {tr("ยกเลิก")}
              </button>
            </>
          ) : (
            <button type="button" className={btnDangerText} disabled={locked} onClick={() => setConfirmReset(true)}>
              {tr("คืนค่าทั้งคลิปเป็นแบบเดิม")}
            </button>
          )}
          <span className="text-sm text-muted">{edited ? tr("แก้ไปแล้ว {n} ฉาก", { n: edited }) : tr("ยังไม่ได้แก้ฉากไหน")}</span>
        </div>
      </div>
    );
  }

  return (
    <div>
      <fieldset className="mt-6">
        <legend className="text-base font-semibold text-navy">{tr("MP4 ไปใช้ข้างนอก")}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className={btnPrimary} disabled={locked} onClick={() => onDownload(false)}>
            {tr("MP4 แนวนอน 16:9")}
          </button>
          <button type="button" className={btnPrimary} disabled={locked} onClick={() => onDownload(true)}>
            {tr("MP4 แนวตั้ง 9:16")}
          </button>
          {making ? (
            <button type="button" className={btnDangerOutline} onClick={onStop}>
              {tr("ยกเลิก")}
            </button>
          ) : null}
        </div>
        <div role="status">
          {making && job?.value != null ? <progress className="mt-3 w-full" max={1} value={job.value} aria-label={tr("ความคืบหน้า")} /> : null}
          {job && (making || job.bad) ? <p className={`mt-1 text-sm ${job.bad ? "text-red-strong" : "text-ink"}`}>{job.message}</p> : null}
        </div>
        <p className={hintClass}>{tr("วิดีโอสร้างในเครื่องนี้จากค่าที่แก้ล่าสุด ใช้เวลาหลายนาที เปิดหน้านี้ค้างไว้จนเสร็จ แนะนำ Chrome หรือ Edge บนคอม")}</p>
      </fieldset>

      <fieldset disabled={locked} className="mt-6">
        <legend className="text-base font-semibold text-navy">{tr("ไฟล์คลิป .html")}</legend>
        <div className="mt-2">
          <button type="button" className={btnSecondary} onClick={() => save("html")}>
            {tr("ดาวน์โหลดคลิปเป็น HTML")}
          </button>
        </div>
        <p className={hintClass}>{tr("เล่นในเบราว์เซอร์บนคอมได้เลย และนำกลับมาอัปโหลดในหัวข้ออื่นเพื่อแก้ต่อได้")}</p>
      </fieldset>

      <fieldset disabled={locked} className="mt-6">
        <legend className="text-base font-semibold text-navy">{tr("สำรองงานไว้แก้ต่อ")}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className={btnSecondary} onClick={() => save("project")}>
            {tr("บันทึกไฟล์งาน")}
          </button>
          <PickFile
            label={tr("เปิดไฟล์งาน")}
            accept=".json,application/json"
            disabled={locked}
            onFile={async (file) => {
              await run(async (a) => {
                await a.openProject(file);
                return tr("เปิดไฟล์งานแล้ว");
              });
              onReplaced();
            }}
          />
        </div>
        <p className={hintClass}>{tr("ไฟล์งานใช้ย้ายไปแก้ต่อเครื่องอื่น หรือเก็บแยกเป็นรายปี เปิดไฟล์งานแล้วจะแทนที่สิ่งที่แก้ไว้ตอนนี้")}</p>
      </fieldset>
    </div>
  );
}
