"use client";

// จอของวิดีโอ .mp4: มีไฟล์แนวนอนหรือแนวตั้งก็ได้ สลับแล้วเล่นต่อจากจุดเดิม ซับไทยมาจากไฟล์ .vtt
import { useImperativeHandle, useRef, useState, type Ref } from "react";
import { publicUrl } from "@/lib/storage";
import { useI18n } from "@/lib/i18n/client";
import type { PlayerState, StageHandle } from "./player-types";

export default function VideoStage({
  ref,
  title,
  wide,
  tall,
  subtitle,
  cover,
  view,
  onState,
}: {
  ref: Ref<StageHandle>;
  title: string;
  wide: string | null;
  tall: string | null;
  subtitle: string | null;
  cover: string | null;
  view: PlayerState;
  onState: (state: Partial<PlayerState>) => void;
}) {
  const { t } = useI18n();
  const video = useRef<HTMLVideoElement>(null);
  const resume = useRef<{ time: number; play: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const path = (view.tall ? tall : wide) ?? wide ?? tall;
  const src = path ? publicUrl(path) : "";

  const showSubs = (on: boolean) => {
    for (const track of video.current?.textTracks ?? []) track.mode = on ? "showing" : "hidden";
  };

  useImperativeHandle(ref, () => {
    const play = () => void video.current?.play().catch(() => {});
    return {
      toggle: () => (video.current?.paused ? play() : video.current?.pause()),
      seek: (time, go) => {
        if (!video.current) return;
        video.current.currentTime = time;
        onState({ time });
        if (go) play();
      },
      setSubs: (on) => {
        showSubs(on);
        onState({ subs: on });
      },
      setSound: (on) => {
        if (video.current) video.current.muted = !on;
        onState({ sound: on });
      },
      setTall: (on) => {
        const v = video.current;
        if (v) resume.current = { time: v.currentTime, play: !v.paused };
        setFailed(false);
        onState({ tall: on });
      },
    };
  }, [onState]);

  if (failed) {
    return (
      <div className="tp-cover">
        <div role="alert" className="tp-loading">
          <p>
            {t.watch.loadFailed}{" "}
            <a href={src} target="_blank" rel="noopener noreferrer">
              {t.watch.openFile}
            </a>
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      <video
        key={src}
        ref={video}
        playsInline
        preload="metadata"
        muted={!view.sound}
        poster={cover ?? undefined}
        crossOrigin={subtitle ? "anonymous" : undefined}
        aria-label={t.watch.videoAria(title)}
        className="tp-media"
        onClick={(e) => (e.currentTarget.paused ? void e.currentTarget.play().catch(() => {}) : e.currentTarget.pause())}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          onState({ total: v.duration });
          showSubs(view.subs);
          const back = resume.current;
          if (!back) return;
          resume.current = null;
          v.currentTime = Math.min(back.time, v.duration || back.time);
          if (back.play) void v.play().catch(() => {});
        }}
        onTimeUpdate={(e) => onState({ time: e.currentTarget.currentTime })}
        onPlay={() => onState({ playing: true })}
        onPause={() => onState({ playing: false })}
        onEnded={(e) => {
          setWaiting(false);
          onState({ playing: false, time: e.currentTarget.duration, total: e.currentTarget.duration });
        }}
        onWaiting={() => setWaiting(true)}
        onPlaying={() => setWaiting(false)}
        onCanPlay={() => setWaiting(false)}
      >
        <source src={src} type="video/mp4" onError={() => setFailed(true)} />
        {subtitle ? <track kind="subtitles" src={publicUrl(subtitle)} srcLang="th" label={t.watch.subtitleLabel} default /> : null}
        {t.watch.noSupport}
      </video>
      {!view.playing && view.time < 0.05 ? (
        <button type="button" className="tp-big" aria-label={t.player.play} onClick={() => void video.current?.play().catch(() => {})}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
            <path d="M6 3l15 9-15 9z" />
          </svg>
        </button>
      ) : null}
      {waiting && view.playing ? <span className="tp-spin" aria-hidden="true" /> : null}
    </>
  );
}
