"use client";

// ตัวเล่นคลิป 2D: วาดสดจากข้อมูล แก้ข้อมูลแล้วเห็นผลทันที ใช้ได้ทั้งหน้าแก้ไขและ (ขั้นถัดไป) หน้านักศึกษา
import { useCallback, useEffect, useRef, useState } from "react";
import SceneView from "@/components/slides/SceneView";
import { btnPrimary, btnSmall } from "@/components/ui/styles";
import { useI18n } from "@/lib/i18n/client";
import { sceneSeconds, subtitleAt, type Clip } from "@/lib/slides";
import { useAssetUrl } from "@/lib/slides-store";

type Props = { clip: Clip; index: number; onIndex: (index: number) => void };

export default function SlidePlayer({ clip, index, onIndex }: Props) {
  const { tr } = useI18n();
  const scene = clip.scenes[index];
  const duration = sceneSeconds(scene);
  const [playing, setPlaying] = useState(false);
  const [clock, setClock] = useState({ id: scene.id, t: 0 });
  const [full, setFull] = useState(false);
  const t = clock.id === scene.id ? clock.t : 0;

  const box = useRef<HTMLDivElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const time = useRef(0);
  const imageUrl = useAssetUrl(scene.image);
  const audioUrl = useAssetUrl(scene.audio);

  const seek = useCallback(
    (value: number) => {
      time.current = value;
      setClock({ id: scene.id, t: value });
      const a = audio.current;
      if (a && a.readyState > 0) a.currentTime = value;
    },
    [scene.id],
  );

  // เปลี่ยนฉาก: เริ่มนับเวลาใหม่
  useEffect(() => {
    time.current = 0;
  }, [scene.id]);

  useEffect(() => {
    const a = audio.current;
    if (!playing) {
      a?.pause();
      return;
    }
    if (a && audioUrl && time.current < (a.duration || Infinity)) {
      a.currentTime = time.current;
      a.play().catch(() => {});
    }
    let last = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      // ระหว่างมีเสียงให้เวลาเดินตามเสียง หลังเสียงจบ (หรือไม่มีเสียง) นับต่อเอง
      const speaking = a && audioUrl && !a.paused && !a.ended;
      time.current = speaking ? a.currentTime : time.current + (now - last) / 1000;
      last = now;
      if (time.current >= duration) {
        if (index < clip.scenes.length - 1) {
          time.current = 0;
          setClock({ id: clip.scenes[index + 1].id, t: 0 });
          onIndex(index + 1);
        } else {
          setClock({ id: scene.id, t: duration });
          setPlaying(false);
        }
        return;
      }
      setClock({ id: scene.id, t: time.current });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      a?.pause();
    };
  }, [playing, audioUrl, duration, index, scene.id, clip.scenes, onIndex]);

  useEffect(() => {
    const change = () => setFull(document.fullscreenElement === box.current);
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);

  const toggle = () => {
    if (!playing && time.current >= duration) {
      seek(0);
      if (index === clip.scenes.length - 1) onIndex(0);
    }
    setPlaying(!playing);
  };
  const go = (next: number) => {
    time.current = 0;
    setClock({ id: clip.scenes[next].id, t: 0 });
    onIndex(next);
  };

  // ตัวเล่นแสดงหลังโหลดข้อมูลฝั่งเบราว์เซอร์แล้ว จึงอ่านค่าจาก document ได้
  const still =
    typeof window !== "undefined" &&
    (document.documentElement.dataset.motion === "reduce" || window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const poster = !playing && t === 0;
  const subtitle = subtitleAt(scene, t);

  return (
    <div ref={box} className={full ? "fixed inset-0 z-[60] flex flex-col items-center justify-center bg-black p-2" : ""}>
      <div
        className="relative aspect-video w-full overflow-hidden rounded-lg bg-[#111a30] [container-type:inline-size]"
        style={full ? { width: "min(100vw, calc((100vh - 6rem) * 16 / 9))" } : undefined}
        onClick={toggle}
      >
        <SceneView key={scene.id} scene={scene} t={t} imageUrl={imageUrl} poster={poster} still={still} />
        {subtitle ? (
          <p className="absolute inset-x-[4cqw] bottom-[1.3cqw] mx-auto hidden w-fit max-w-[92cqw] rounded-[0.9cqw] bg-[#111a30]/90 px-[1.8cqw] py-[0.5cqw] text-center text-[2.3cqw] leading-snug text-white sm:block">
            {subtitle}
          </p>
        ) : null}
      </div>
      {/* จอมือถือ: ซับอยู่ใต้จอ ตัวหนังสือจะได้ไม่เล็กเกินไป */}
      <p className={`min-h-12 py-2 text-center text-sm sm:hidden ${full ? "text-white" : "text-ink"}`}>{subtitle}</p>
      <audio ref={audio} src={audioUrl || undefined} preload="auto" />
      <div className="mt-2 flex w-full flex-wrap items-center gap-2">
        <button type="button" className={btnPrimary} onClick={toggle}>
          {playing ? tr("หยุด") : tr("เล่น")}
        </button>
        <button type="button" className={btnSmall} onClick={() => go(index - 1)} disabled={index === 0}>
          {tr("ฉากก่อน")}
        </button>
        <button type="button" className={btnSmall} onClick={() => go(index + 1)} disabled={index === clip.scenes.length - 1}>
          {tr("ฉากถัดไป")}
        </button>
        <span className={`tabular text-sm ${full ? "text-white" : "text-muted"}`}>
          {tr("ฉาก {n} จาก {total}", { n: index + 1, total: clip.scenes.length })}
        </span>
        <button
          type="button"
          className={`${btnSmall} ml-auto`}
          onClick={() => {
            // iPhone ไม่มีโหมดเต็มจอของเบราว์เซอร์ จึงขยายในหน้าแทน
            if (!box.current?.requestFullscreen) setFull(!full);
            else if (full) document.exitFullscreen();
            else box.current.requestFullscreen();
          }}
        >
          {full ? tr("ออกจากเต็มจอ") : tr("เต็มจอ")}
        </button>
        <input
          type="range"
          min={0}
          max={duration}
          step={0.1}
          value={Math.min(t, duration)}
          onChange={(e) => seek(Number(e.target.value))}
          aria-label={tr("ตำแหน่งในฉาก")}
          className="min-h-8 w-full basis-full accent-[#e8642c]"
        />
      </div>
    </div>
  );
}
