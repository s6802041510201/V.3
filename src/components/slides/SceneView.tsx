"use client";

// วาดหนึ่งฉาก ณ เวลา t ลงบนจอ 16:9 (หน่วย cqw = 1% ของความกว้างจอ จึงย่อ/ขยายได้ทุกขนาด)
import { useState } from "react";
import { highlightAt, type Scene } from "@/lib/slides";

type Props = {
  scene: Scene;
  t: number;
  imageUrl: string;
  /** ภาพนิ่งตอนยังไม่เล่น: แสดงทุกอย่างพร้อมกัน ไม่ซูม */
  poster: boolean;
  /** ผู้ใช้เลือกลดการเคลื่อนไหว */
  still: boolean;
};

export default function SceneView({ scene, t, imageUrl, poster, still }: Props) {
  const appear = (at: number): React.CSSProperties => {
    const on = poster || t >= at;
    return {
      opacity: on ? 1 : 0,
      transform: on || still ? "none" : "translateY(2cqw)",
      transition: still ? "none" : "opacity .5s, transform .5s",
    };
  };

  if (scene.type === "title") {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center bg-[linear-gradient(135deg,#111a30,#2b3a75)] px-[6cqw] pb-[6cqw] text-center text-white">
        <p className="font-heading text-[6.4cqw] leading-tight text-white" style={appear(0.2)}>
          {scene.heading}
        </p>
        <span aria-hidden="true" className="my-[2cqw] block h-[0.7cqw] w-[14cqw] rounded-full bg-[#e8642c]" style={appear(0.7)} />
        <p className="text-[3cqw] leading-snug text-white/90" style={appear(1.1)}>
          {scene.sub}
        </p>
      </div>
    );
  }

  if (scene.type === "cards") {
    const columns = scene.cards.length === 4 ? 2 : Math.min(3, Math.max(1, scene.cards.length));
    return (
      <div className="absolute inset-0 flex flex-col items-center bg-[#eef1fa] px-[5cqw] pt-[3cqw] text-center text-[#111a30]">
        <p className="font-heading text-[4cqw] leading-tight text-[#111a30]" style={appear(0.1)}>
          {scene.heading}
        </p>
        <div
          className="mt-[2.5cqw] grid w-full gap-[2cqw]"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {scene.cards.map((card, i) => (
            <div key={i} style={appear(0.6 + i * 0.5)}>
              <div className="rounded-[1.6cqw] border-b-[0.8cqw] border-[#e8642c] bg-white px-[1.5cqw] py-[1.4cqw] shadow-md">
                <p className="text-[2.4cqw] leading-snug text-[#465073]">{card.title}</p>
                <p className="font-heading text-[4.6cqw] leading-tight break-words text-[#111a30]">{card.value}</p>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-[2cqw] text-[2.3cqw] leading-snug" style={appear(0.6 + scene.cards.length * 0.5)}>
          {scene.sub}
        </p>
      </div>
    );
  }

  return <ScreenScene scene={scene} t={t} imageUrl={imageUrl} poster={poster} still={still} appear={appear} />;
}

function ScreenScene({
  scene,
  t,
  imageUrl,
  poster,
  still,
  appear,
}: Props & { appear: (at: number) => React.CSSProperties }) {
  // สัดส่วนกว้าง/สูงของรูป ใช้จัดกรอบให้พอดีรูป กรอบเน้นจึงตรงตำแหน่งเสมอ
  const [ratio, setRatio] = useState(1.6);
  const active = poster ? -1 : highlightAt(scene, t);
  const current = scene.highlights[active];
  const origin = current ? `${(current.x + current.w / 2) * 100}% ${(current.y + current.h / 2) * 100}%` : "50% 50%";
  const move = still ? "none" : "transform .8s ease, transform-origin .8s ease";

  return (
    <div className="absolute inset-0 bg-[linear-gradient(160deg,#dfe6fb,#f7f4ee)]">
      <p
        className="absolute inset-x-[4cqw] top-[1.6cqw] mx-auto flex w-fit max-w-[92cqw] items-center gap-[1.2cqw] rounded-full bg-white px-[2.4cqw] py-[0.7cqw] text-[2.5cqw] leading-snug font-semibold text-[#111a30] shadow-md"
        style={appear(0.1)}
      >
        {scene.sub ? (
          <span className="flex size-[3.8cqw] shrink-0 items-center justify-center rounded-full bg-[#e8642c] text-white">
            {scene.sub}
          </span>
        ) : null}
        <span>{scene.heading}</span>
      </p>
      <div className="absolute inset-x-0 top-[9cqw] flex h-[39.5cqw] items-center justify-center">
        <div
          className="relative overflow-hidden rounded-[1cqw] border-[0.4cqw] border-[#2b3a75] bg-white shadow-xl"
          style={{ width: `min(92cqw, ${(39.5 * ratio).toFixed(2)}cqw)`, aspectRatio: ratio }}
        >
          <div
            className="absolute inset-0"
            style={{ transform: current && !still ? "scale(1.45)" : "scale(1)", transformOrigin: origin, transition: move }}
          >
            {imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- รูปจากผู้ใช้เป็น blob: ใช้ next/image ไม่ได้
              <img
                src={imageUrl}
                alt={scene.heading}
                className="block h-full w-full object-fill"
                onLoad={(e) => {
                  const img = e.currentTarget;
                  if (img.naturalHeight) setRatio(img.naturalWidth / img.naturalHeight);
                }}
              />
            ) : null}
            {scene.highlights.map((h, i) =>
              poster || i === active ? (
                <span
                  key={i}
                  aria-hidden="true"
                  className="absolute rounded-[0.6cqw] border-[0.35cqw] border-[#e8642c]"
                  style={{
                    left: `${h.x * 100}%`,
                    top: `${h.y * 100}%`,
                    width: `${h.w * 100}%`,
                    height: `${h.h * 100}%`,
                    boxShadow: poster ? "none" : "0 0 0 120cqw rgba(10,16,40,.28)",
                  }}
                />
              ) : null,
            )}
            {current ? (
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="absolute w-[3cqw] drop-shadow-md"
                style={{
                  left: `${(current.x + current.w * 0.62) * 100}%`,
                  top: `${(current.y + current.h * 0.6) * 100}%`,
                  transition: still ? "none" : "left .7s ease, top .7s ease",
                }}
              >
                <path d="M4 2l15 11h-7l-4 8z" fill="#fff" stroke="#111a30" strokeWidth="1.6" />
              </svg>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
