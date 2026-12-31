"use client";

// ตัวเล่นของทุกหัวข้อ: คลิป .html และวิดีโอ .mp4 ใช้จอ แถบปุ่ม และรายการบทแบบเดียวกัน
// มือถือแนวตั้งเปิดภาพแนวตั้งให้เอง ถ้าคลิปนั้นมี
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { formatDuration } from "@/lib/format";
import { useI18n } from "@/lib/i18n/client";
import type { Chapter } from "@/lib/quest-types";
import ClipStage from "./ClipStage";
import VideoStage from "./VideoStage";
import type { PlayerState, StageHandle } from "./player-types";
import "./topic-player.css";

const ICONS = {
  play: "M7 4.5l12 7.5-12 7.5z",
  pause: "M8 5v14M16 5v14",
  again: "M4.5 12a7.5 7.5 0 107.5-7.5H7M10 1.5l-3 3 3 3",
  subs: "M4.5 5.5h15A1.5 1.5 0 0121 7v10a1.5 1.5 0 01-1.5 1.5h-15A1.5 1.5 0 013 17V7a1.5 1.5 0 011.5-1.5zM6.5 12h4M13.5 12h4M6.5 15h7M16.5 15h1",
  sound: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 010 6M18 6.5a7.5 7.5 0 010 11",
  mute: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5",
  tall: "M8.5 3.5h7A1.5 1.5 0 0117 5v14a1.5 1.5 0 01-1.5 1.5h-7A1.5 1.5 0 017 19V5a1.5 1.5 0 011.5-1.5z",
  wide: "M5 7h14a1.5 1.5 0 011.5 1.5v7A1.5 1.5 0 0119 17H5a1.5 1.5 0 01-1.5-1.5v-7A1.5 1.5 0 015 7z",
  full: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  exit: "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5",
};
const Glyph = ({ name }: { name: keyof typeof ICONS }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" fill={name === "play" ? "currentColor" : "none"} stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <path d={ICONS[name]} />
  </svg>
);

const phonePortrait = () => window.matchMedia("(orientation: portrait) and (max-width: 767px)").matches;

export type TopicPlayerProps = {
  title: string;
  /** ที่อยู่คลิป .html มีค่า = ใช้แทนวิดีโอ */
  clipSrc: string | null;
  video169: string | null;
  video916: string | null;
  subtitle: string | null;
  cover: string | null;
  chapters: Chapter[];
  duration: number | null;
  next: { href: string; label: string } | null;
};

export default function TopicPlayer({ title, clipSrc, video169, video916, subtitle, cover, chapters: saved, duration, next }: TopicPlayerProps) {
  const { t } = useI18n();
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<StageHandle>(null);
  const list = useRef<HTMLOListElement>(null);
  const [state, setState] = useState<PlayerState>({
    playing: false,
    time: 0,
    total: duration ?? 0,
    tall: !clipSrc && !video169,
    subs: true,
    sound: true,
  });
  const [ready, setReady] = useState(!clipSrc);
  const [canTall, setCanTall] = useState(!clipSrc && !!video169 && !!video916);
  const [chapters, setChapters] = useState(saved);
  const [full, setFull] = useState<"" | "native" | "page">("");
  const [open, setOpen] = useState(false); // รายการบทบนมือถือ

  const onState = useCallback((part: Partial<PlayerState>) => setState((s) => ({ ...s, ...part })), []);
  const onReady = useCallback((info: { canTall: boolean; chapters: Chapter[] }) => {
    setReady(true);
    setCanTall(info.canTall);
    if (info.chapters.length) setChapters(info.chapters);
    if (info.canTall && phonePortrait()) stage.current?.setTall(true);
  }, []);
  const onFull = useCallback((on: boolean) => setFull(on ? "page" : ""), []);

  useEffect(() => {
    if (!clipSrc && video169 && video916 && phonePortrait()) stage.current?.setTall(true);
  }, [clipSrc, video169, video916]);

  // เต็มจอ: ขยายทั้งจอและแถบปุ่ม ถ้าเบราว์เซอร์ไม่มีโหมดนี้ (iPhone) ให้ขยายเต็มหน้าเว็บแทน
  useEffect(() => {
    const change = () => setFull(document.fullscreenElement === box.current ? "native" : "");
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);
  useEffect(() => {
    if (full !== "page") return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setFull("");
    document.documentElement.style.overflow = "hidden";
    window.addEventListener("keydown", esc);
    return () => {
      document.documentElement.style.overflow = "";
      window.removeEventListener("keydown", esc);
    };
  }, [full]);
  function toggleFull() {
    if (full === "native") void document.exitFullscreen();
    else if (full === "page") setFull("");
    else if (box.current?.requestFullscreen) box.current.requestFullscreen().catch(() => setFull("page"));
    else setFull("page");
  }

  const ended = !state.playing && state.total > 0 && state.time >= state.total - 0.25;
  let active = -1;
  if (state.time > 0) for (let i = 0; i < chapters.length; i++) if (chapters[i].time_sec <= state.time + 0.05) active = i;

  // เลื่อนรายการบทตามเวลาที่เล่น (เลื่อนเฉพาะในกล่อง ไม่ขยับทั้งหน้า)
  useEffect(() => {
    const ol = list.current;
    const li = ol?.children[active] as HTMLElement | undefined;
    if (!ol || !li || ol.scrollHeight <= ol.clientHeight) return;
    if (li.offsetTop < ol.scrollTop || li.offsetTop + li.offsetHeight > ol.scrollTop + ol.clientHeight) ol.scrollTop = li.offsetTop - ol.clientHeight / 3;
  }, [active]);

  if (!clipSrc && !video169 && !video916) {
    return <p className="rounded-lg border border-line bg-surface p-6">{t.watch.noVideo}</p>;
  }

  const time = Math.min(state.time, state.total || state.time);
  const playLabel = state.playing ? t.player.pause : ended ? t.player.again : t.player.play;
  const hasSubs = !!clipSrc || !!subtitle;

  return (
    <div className={`tp${state.tall ? " is-tall" : ""}`}>
      <div ref={box} className={`tp-box on-dark${full ? " is-full" : ""}${full === "page" ? " is-page" : ""}`}>
        <div className="tp-stage">
          {clipSrc ? (
            <ClipStage ref={stage} src={clipSrc} cover={cover} title={title} onReady={onReady} onState={onState} onFull={onFull} />
          ) : (
            <VideoStage ref={stage} title={title} wide={video169} tall={video916} subtitle={subtitle} cover={cover} view={state} onState={onState} />
          )}
          {ended ? (
            <div className="tp-cover tp-end">
              {cover ? (
                // eslint-disable-next-line @next/next/no-img-element -- ภาพย่อมาแล้ว
                <img src={cover} alt="" />
              ) : null}
              <div className="tp-end-buttons">
                <button type="button" className="tp-white" onClick={() => stage.current?.seek(0, true)}>
                  <Glyph name="again" />
                  {t.player.again}
                </button>
                {next && !full ? (
                  <Link href={next.href} className="tp-next">
                    {next.label}
                  </Link>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        <div role="group" aria-label={t.player.controls} className="tp-bar">
          <button type="button" className="tp-play" disabled={!ready} onClick={() => (ended ? stage.current?.seek(0, true) : stage.current?.toggle())}>
            <Glyph name={state.playing ? "pause" : ended ? "again" : "play"} />
            {playLabel}
          </button>
          <input
            type="range"
            min={0}
            max={state.total || 1}
            step={0.1}
            value={time}
            disabled={!ready}
            aria-label={t.player.position}
            aria-valuetext={`${formatDuration(Math.floor(time))} / ${formatDuration(Math.floor(state.total))}`}
            style={{ "--p": `${state.total ? (time / state.total) * 100 : 0}%` } as React.CSSProperties}
            onChange={(e) => {
              const to = Number(e.target.value);
              onState({ time: to });
              stage.current?.seek(to);
            }}
          />
          <span className="tp-time tabular">
            {formatDuration(Math.floor(time))} / {formatDuration(Math.floor(state.total))}
          </span>
          <div className="tp-tools">
            {hasSubs ? (
              <button type="button" aria-pressed={state.subs} disabled={!ready} onClick={() => stage.current?.setSubs(!state.subs)}>
                <Glyph name="subs" />
                {t.player.subs}
              </button>
            ) : null}
            <button type="button" aria-pressed={state.sound} disabled={!ready} onClick={() => stage.current?.setSound(!state.sound)}>
              <Glyph name={state.sound ? "sound" : "mute"} />
              {t.player.sound}
            </button>
            {canTall ? (
              <button type="button" onClick={() => stage.current?.setTall(!state.tall)}>
                <Glyph name={state.tall ? "wide" : "tall"} />
                {state.tall ? t.player.wide : t.player.tall}
              </button>
            ) : null}
            <button type="button" onClick={toggleFull}>
              <Glyph name={full ? "exit" : "full"} />
              {full ? t.player.exitFull : t.player.full}
            </button>
          </div>
        </div>
      </div>

      {chapters.length > 0 || !ready ? (
        <aside aria-label={t.watch.chapters} className={`tp-side${open ? " is-open" : ""}`}>
          <div className="tp-side-in">
            <h2>{t.watch.chapters}</h2>
            <button type="button" className="tp-side-toggle" aria-expanded={open} aria-controls={listId} disabled={!chapters.length} onClick={() => setOpen(!open)}>
              <span>
                {t.watch.chapters}
                {chapters.length ? ` (${chapters.length})` : ""}
              </span>
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>
            {chapters.length ? (
              <ol id={listId} ref={list}>
                {chapters.map((c, i) => (
                  <li key={`${c.time_sec}-${i}`}>
                    <button type="button" disabled={!ready} aria-current={i === active ? "true" : undefined} onClick={() => stage.current?.seek(c.time_sec + 0.01, true)}>
                      <span className="tabular">{formatDuration(Math.floor(c.time_sec))}</span>
                      <span>{c.title}</span>
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              <p id={listId} className="tp-side-wait">
                {t.clip.loading}
              </p>
            )}
          </div>
        </aside>
      ) : null}
    </div>
  );
}
