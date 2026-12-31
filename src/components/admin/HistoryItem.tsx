// หนึ่งเหตุการณ์ในประวัติ: ใคร ทำอะไร กับหัวข้อไหน (ใช้ทั้งแดชบอร์ดและหน้าประวัติ)
import Link from "next/link";
import { type HistoryEvent, initial, type Tone, when } from "@/lib/history";
import type { Tr } from "@/lib/i18n/tr";

const TONE: Record<Tone, string> = {
  add: "bg-navy",
  edit: "bg-amber",
  publish: "bg-teal-strong",
  remove: "bg-red-strong",
};

export default function HistoryItem({ event: e, name, tr, lang, detail = false }: { event: HistoryEvent; name: string | null; tr: Tr; lang: "th" | "en"; detail?: boolean }) {
  const t = when(e.at, lang);
  // หน้าประวัติจัดกลุ่มตามวันอยู่แล้ว จึงแสดงแค่เวลา
  const time = detail ? t.time : t.kind === "today" ? (t.minutes < 1 ? tr("เมื่อสักครู่") : t.minutes < 60 ? tr("{n} นาทีที่แล้ว", { n: t.minutes }) : tr("วันนี้ {time}", { time: t.time })) : t.kind === "yesterday" ? tr("เมื่อวาน {time}", { time: t.time }) : `${t.day} ${t.time}`;
  const who = name ?? tr("ระบบ (Supabase)");
  return (
    <li className="flex gap-3 px-5 py-3.5">
      <span aria-hidden="true" className="relative mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-tint font-semibold text-navy">
        {name ? initial(name) : "–"}
        <span className={`absolute -right-0.5 -bottom-0.5 size-3.5 rounded-full border-2 border-surface ${TONE[e.tone]}`} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-ink">
          <span className="font-semibold">{who}</span> {tr(e.verb)}{" "}
          {e.mediaId ? (
            <Link href={`/admin/media/${e.mediaId}`} className="font-medium text-navy underline underline-offset-4 hover:text-orange-strong">
              {e.target}
            </Link>
          ) : (
            <span className="font-medium">{e.target}</span>
          )}
        </p>
        {e.changes.length && !detail ? <p className="truncate text-sm text-muted">{e.changes.map((c) => tr(c.label)).join(" · ")}</p> : null}
        {e.changes.length && detail ? (
          <ul className="mt-2 space-y-1.5 rounded-md bg-canvas px-4 py-3 text-sm">
            {e.changes.map((c) => (
              <li key={c.label} className="break-words text-ink">
                <span className="font-semibold">{tr(c.label)}: </span>
                {c.before === null ? null : (
                  <>
                    <del className="text-muted">{c.before}</del> <span aria-label={tr("เปลี่ยนเป็น")}>→</span>{" "}
                  </>
                )}
                {tr(c.after ?? "")}
              </li>
            ))}
          </ul>
        ) : null}
        {detail ? null : <p className="text-sm text-muted">{time}</p>}
      </div>
      {detail ? <span className="tabular shrink-0 pt-0.5 text-sm text-muted">{time}</span> : null}
    </li>
  );
}
