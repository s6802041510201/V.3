"use client";

// จอของคลิป .html: โหลดไฟล์ที่บีบอัดมาคลาย แล้วเปิดในกรอบที่แยกจากเว็บหลัก
// sandbox="allow-scripts" ทำให้โค้ดในคลิปอ่านคุกกี้หรือข้อมูลล็อกอินของเว็บไม่ได้
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { withBridge, type ClipCommand, type ClipMessage } from "@/lib/clip-bridge";
import { gunzip } from "@/lib/clip-file";
import { useI18n } from "@/lib/i18n/client";
import type { Chapter } from "@/lib/quest-types";
import type { PlayerState, StageHandle } from "./player-types";

export default function ClipStage({
  ref,
  src,
  cover,
  title,
  onReady,
  onState,
  onFull,
}: {
  ref: Ref<StageHandle>;
  src: string;
  cover: string | null;
  title: string;
  onReady: (info: { canTall: boolean; chapters: Chapter[] }) => void;
  onState: (state: PlayerState) => void;
  onFull: (on: boolean) => void;
}) {
  const { t } = useI18n();
  const frame = useRef<HTMLIFrameElement>(null);
  const [percent, setPercent] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [tap, setTap] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    // ออกจากหน้าก่อนโหลดเสร็จ: หยุดอ่านไฟล์เงียบ ๆ (ใช้ abort แล้ว Next.js แจ้งเป็น error ทั้งที่ไม่ใช่)
    let stopped = false;
    let reader: ReadableStreamDefaultReader<Uint8Array<ArrayBuffer>> | undefined;
    (async () => {
      const res = await fetch(src);
      if (!res.ok || !res.body) throw new Error();
      reader = res.body.getReader();
      if (stopped) return void reader.cancel();
      const size = Number(res.headers.get("X-File-Size"));
      const parts: BlobPart[] = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (stopped) return;
        if (done) break;
        parts.push(value);
        got += value.length;
        if (size) setPercent(Math.min(99, Math.floor((got / size) * 100)));
      }
      const html = await (await gunzip(new Blob(parts))).text();
      if (stopped || !frame.current) return;
      frame.current.srcdoc = withBridge(html);
    })().catch(() => {
      if (!stopped) setState("failed");
    });
    return () => {
      stopped = true;
      reader?.cancel().catch(() => {});
    };
  }, [src, round]);

  useEffect(() => {
    const listen = (e: MessageEvent<ClipMessage | undefined>) => {
      if (!frame.current || e.source !== frame.current.contentWindow) return;
      const d = e.data;
      if (d?.clip === "ready") {
        setState("ready");
        onReady({ canTall: d.canTall, chapters: d.chapters });
      } else if (d?.clip === "state") {
        if (d.playing && d.time > 0) setTap(false);
        onState(d);
      } else if (d?.clip === "tap") setTap(true);
      else if (d?.clip === "full") onFull(d.on === true);
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, [onReady, onState, onFull]);

  useImperativeHandle(ref, () => {
    const send = (c: ClipCommand) => frame.current?.contentWindow?.postMessage(c, "*");
    return {
      toggle: () => send({ cmd: "toggle" }),
      seek: (time, play) => {
        send({ cmd: "seek", time });
        if (play) send({ cmd: "play" });
      },
      setSubs: (on) => send({ cmd: "subs", on }),
      setSound: (on) => send({ cmd: "sound", on }),
      setTall: (on) => send({ cmd: "tall", on }),
    };
  }, []);

  return (
    <>
      <iframe ref={frame} title={title} sandbox="allow-scripts" allow="autoplay; fullscreen" className="tp-media" />
      {tap ? (
        <p role="status" className="tp-tap">
          {t.player.tap}
        </p>
      ) : null}
      {state !== "ready" ? (
        <div className="tp-cover">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element -- ภาพย่อมาแล้ว
            <img src={cover} alt="" />
          ) : null}
          {state === "loading" ? (
            <div className="tp-loading">
              <p>
                {t.clip.loading} <span className="tabular">{percent}%</span>
              </p>
              <div role="progressbar" aria-label={t.clip.loading} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
                <span style={{ width: `${percent}%` }} />
              </div>
            </div>
          ) : (
            <div role="alert" className="tp-loading">
              <p>{t.clip.failed}</p>
              <button
                type="button"
                className="tp-white"
                onClick={() => {
                  setPercent(0);
                  setState("loading");
                  setRound((r) => r + 1);
                }}
              >
                {t.clip.retry}
              </button>
            </div>
          )}
        </div>
      ) : null}
    </>
  );
}
