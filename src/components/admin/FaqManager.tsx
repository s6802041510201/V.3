"use client";

// จัดการคำถามที่พบบ่อย: ฟอร์มเพิ่ม/แก้อยู่บนสุด รายการอยู่ด้านล่าง
// Admin เผยแพร่ ซ่อน ลบ และจัดลำดับได้ · Teacher เพิ่มและแก้ได้เฉพาะฉบับร่าง (API และฐานข้อมูลตรวจซ้ำ)
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import ReorderList from "@/components/admin/ReorderList";
import { useToast } from "@/components/admin/ToastProvider";
import Icon from "@/components/ui/Icon";
import { badgeClass, btnAccent, btnDangerText, btnPrimary, btnSecondary, btnSmall, cardClass, hintClass, inputClass, labelClass } from "@/components/ui/styles";
import { ANSWER_MAX, type Faq, type FaqInput, QUESTION_MAX } from "@/lib/faq";
import { faqTopicIds, faqTopicLabel, type FaqTopicId } from "@/lib/faq-topics";
import type { LiveState } from "@/lib/format";
import { useI18n } from "@/lib/i18n/client";
import { trNow } from "@/lib/i18n/tr";

export type FaqTopic = { id: string; episode_no: number; title: string; live_state: LiveState };
type Editing = { id: string | null; base: FaqInput; value: FaqInput };

const EMPTY: FaqInput = { question: "", answer: "", category: "", media_id: null, is_published: false };
const pick = ({ question, answer, category, media_id, is_published }: Faq): FaqInput => ({ question, answer, category, media_id, is_published });

class ApiError extends Error {
  constructor(message: string, readonly conflict = false) {
    super(message);
  }
}

async function send(url: string, method: string, body?: unknown): Promise<void> {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }).catch(() => null);
  if (!res) throw new ApiError(trNow("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจอินเทอร์เน็ตแล้วลองใหม่"));
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? trNow("ทำรายการไม่สำเร็จ กรุณาลองอีกครั้ง"), !!data.conflict);
}

export default function FaqManager({ faqs, topics, canPublish }: { faqs: Faq[]; topics: FaqTopic[]; canPublish: boolean }) {
  const { tr, lang } = useI18n();
  const router = useRouter();
  const { toast } = useToast();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<Faq | null>(null);
  const [leaving, setLeaving] = useState<{ next: Editing | null; href?: string } | null>(null);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<FaqTopicId | "all">("all");
  const [order, setOrder] = useState<string[] | null>(null); // ลำดับที่กำลังจัด ยังไม่บันทึก
  const formRef = useRef<HTMLFormElement>(null);

  const editingId = editing ? (editing.id ?? "new") : null;
  useEffect(() => {
    if (!editingId) return;
    formRef.current?.scrollIntoView({ block: "center" });
    formRef.current?.querySelector<HTMLElement>("#faq-question")?.focus({ preventScroll: true });
  }, [editingId]);

  const dirty = !!editing && JSON.stringify(editing.base) !== JSON.stringify(editing.value);
  // พิมพ์ค้างไว้แล้วจะปิดหน้าหรือกดไปเมนูอื่น ให้ถามก่อน
  useEffect(() => {
    if (!dirty) return;
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.("a");
      if (!link || link.target === "_blank" || link.origin !== window.location.origin || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      if (link.pathname === window.location.pathname) return;
      e.preventDefault();
      e.stopPropagation();
      setLeaving({ next: null, href: link.pathname + link.search + link.hash });
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty]);

  const topicById = new Map(topics.map((t) => [t.id, t]));
  const byId = new Map(faqs.map((f) => [f.id, f]));
  // คำถามที่เพิ่งเพิ่มระหว่างจัดลำดับ ให้ต่อท้าย
  const sorted = order ? [...order.flatMap((id) => byId.get(id) ?? []), ...faqs.filter((f) => !order.includes(f.id))] : faqs;
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const inGroup = group === "all" ? faqTopicIds.flatMap((id) => sorted.filter((f) => f.category === id)) : sorted.filter((f) => f.category === group);
  const shown = words.length ? inGroup.filter((f) => words.every((w) => `${f.question} ${f.answer} ${faqTopicLabel(f.category, lang)} ${topicById.get(f.media_id ?? "")?.title ?? ""}`.toLowerCase().includes(w))) : inGroup;
  const canReorder = canPublish && !words.length && group !== "all" && inGroup.length > 1;

  function open(next: Editing | null) {
    setEditing(next);
    setError("");
    setConflict(false);
  }
  const ask = (next: Editing | null) => (dirty ? setLeaving({ next }) : open(next));

  async function run(action: () => Promise<void>, done: string): Promise<boolean> {
    setBusy(true);
    try {
      await action();
      toast(done, "success");
      router.refresh();
      return true;
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : tr("ทำรายการไม่สำเร็จ กรุณาลองอีกครั้ง"), "error");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function save(overwrite = false) {
    if (!editing) return;
    const { id, base, value } = editing;
    if (!value.question.trim() || !value.answer.trim()) {
      setError(value.question.trim() ? tr("กรุณาพิมพ์คำตอบ") : tr("กรุณาพิมพ์คำถาม"));
      formRef.current?.querySelector<HTMLElement>(value.question.trim() ? "#faq-answer" : "#faq-question")?.focus();
      return;
    }
    setBusy(true);
    setError("");
    setConflict(false);
    try {
      await send(id ? `/api/admin/faqs/${id}` : "/api/admin/faqs", id ? "PUT" : "POST", id && !overwrite ? { ...value, base } : value);
      toast(value.is_published ? tr("บันทึกแล้ว นักศึกษาเห็นคำถามนี้แล้ว") : tr("บันทึกเป็นฉบับร่างแล้ว"), "success");
      setEditing(null);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : tr("ทำรายการไม่สำเร็จ กรุณาลองอีกครั้ง"));
      setConflict(cause instanceof ApiError && cause.conflict);
    } finally {
      setBusy(false);
    }
  }

  const set = (patch: Partial<FaqInput>) => {
    setEditing((e) => (e ? { ...e, value: { ...e.value, ...patch } } : e));
    if (!conflict) setError("");
  };
  const topicLabel = (id: string) => {
    const t = topicById.get(id);
    return t ? tr("หัวข้อ {v1}", { v1: `${t.episode_no}. ${t.title}` }) : tr("หัวข้อที่อยู่ในถังขยะ");
  };

  const row = (f: Faq) => {
    const locked = !canPublish && f.is_published;
    return (
      <article className="faq-row">
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold text-navy">{f.question}</h3>
          <p className="mt-1 line-clamp-2 text-sm text-ink">{f.answer}</p>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
            <span className={`${badgeClass} ${f.is_published ? "bg-teal/10 text-teal-strong" : "bg-tint text-navy"}`}>{f.is_published ? tr("เผยแพร่อยู่") : tr("ฉบับร่าง")}</span>
            <span className="min-w-0">{faqTopicLabel(f.category, lang)}</span>
            {f.media_id ? <span className="min-w-0">· {topicLabel(f.media_id)}</span> : null}
          </p>
        </div>
        <div className="faq-actions">
          {locked ? (
            <span className="text-sm text-muted">{tr("Admin เป็นคนแก้")}</span>
          ) : (
            <button type="button" disabled={busy} onClick={() => ask({ id: f.id, base: pick(f), value: pick(f) })} className={btnSmall} aria-label={tr("แก้ไข “{q}”", { q: f.question })}>
              {tr("แก้ไข")}
            </button>
          )}
          {canPublish ? (
            <>
              <button
                type="button"
                disabled={busy || editing?.id === f.id}
                onClick={() => void run(() => send(`/api/admin/faqs/${f.id}`, "PUT", { ...pick(f), is_published: !f.is_published, base: pick(f) }), f.is_published ? tr("ซ่อนจากนักศึกษาแล้ว") : tr("เผยแพร่แล้ว"))}
                className={btnSmall}
                aria-label={f.is_published ? tr("ซ่อน “{q}” จากนักศึกษา", { q: f.question }) : tr("เผยแพร่ “{q}”", { q: f.question })}
              >
                {f.is_published ? tr("ซ่อน") : tr("เผยแพร่")}
              </button>
              <button type="button" disabled={busy} onClick={() => setRemoving(f)} className={btnDangerText} aria-label={tr("ลบ “{q}”", { q: f.question })}>
                {tr("ลบ")}
              </button>
            </>
          ) : null}
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-6">
      {editing ? (
        <form
          ref={formRef}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
          className={cardClass}
          aria-labelledby="faq-form-title"
        >
          <div className="card-head px-5 py-4">
            <h2 id="faq-form-title" className="dash-title text-lg">
              <Icon name="draft" size={24} />
              {editing.id ? tr("แก้ไขคำถาม") : tr("เพิ่มคำถามใหม่")}
            </h2>
          </div>
          <div className="space-y-5 p-5">
            <div>
              <label htmlFor="faq-question" className={labelClass}>
                {tr("คำถาม")} <span className="text-red-strong">*</span>
              </label>
              <input id="faq-question" value={editing.value.question} maxLength={QUESTION_MAX} required onChange={(e) => set({ question: e.target.value })} placeholder={tr("เช่น ลืมรหัสผ่าน ICIT Account ต้องทำอย่างไร")} className={inputClass} />
              <p className={hintClass}>{tr("เขียนแบบที่นักศึกษาจะถามจริง จะค้นหาเจอง่าย")}</p>
            </div>
            <div>
              <label htmlFor="faq-answer" className={labelClass}>
                {tr("คำตอบ")} <span className="text-red-strong">*</span>
              </label>
              <textarea id="faq-answer" rows={5} value={editing.value.answer} maxLength={ANSWER_MAX} required onChange={(e) => set({ answer: e.target.value })} className={inputClass} />
              <p className={hintClass}>
                {tr("ตอบให้จบใน 2–4 บรรทัด วางลิงก์ https:// ได้ นักศึกษากดเปิดได้เลย")} ({editing.value.answer.length}/{ANSWER_MAX})
              </p>
            </div>
            <div>
              <label htmlFor="faq-category" className={labelClass}>
                {tr("อยู่ในหัวข้อ")}
              </label>
              <select id="faq-category" value={editing.value.category} onChange={(e) => set({ category: e.target.value as FaqTopicId })} className={inputClass}>
                {faqTopicIds.map((id, i) => (
                  <option key={id} value={id}>
                    {id ? `${i + 1}. ` : ""}
                    {faqTopicLabel(id, lang)}
                  </option>
                ))}
              </select>
              <p className={hintClass}>{tr("นักศึกษาจะเห็นคำถามนี้ใต้หัวข้อที่เลือก")}</p>
            </div>
            <div>
              <label htmlFor="faq-topic" className={labelClass}>
                {tr("คลิปที่เกี่ยวข้อง (ไม่บังคับ)")}
              </label>
              <select id="faq-topic" value={editing.value.media_id ?? ""} onChange={(e) => set({ media_id: e.target.value || null })} className={inputClass}>
                <option value="">{tr("ไม่มีคลิป")}</option>
                {editing.value.media_id && !topicById.has(editing.value.media_id) ? <option value={editing.value.media_id}>{tr("หัวข้อที่อยู่ในถังขยะ")}</option> : null}
                {topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.episode_no}. {t.title}
                    {t.live_state === "live" ? "" : ` (${tr("ยังไม่เผยแพร่")})`}
                  </option>
                ))}
              </select>
              <p className={hintClass}>{tr("ถ้าเลือก จะมีลิงก์ให้นักศึกษากดไปดูคลิปต่อ เมื่อหัวข้อนั้นเผยแพร่แล้ว")}</p>
            </div>
            {canPublish ? (
              <fieldset>
                <legend className={labelClass}>{tr("สถานะการเผยแพร่")}</legend>
                {([false, true] as const).map((v) => (
                  <label key={String(v)} className="flex min-h-11 cursor-pointer items-center gap-3">
                    <input type="radio" name="faq-status" checked={editing.value.is_published === v} onChange={() => set({ is_published: v })} className="size-5 accent-navy" />
                    {v ? tr("เผยแพร่ (นักศึกษาเห็นทันทีที่บันทึก)") : tr("ฉบับร่าง (นักศึกษายังมองไม่เห็น)")}
                  </label>
                ))}
              </fieldset>
            ) : (
              <p className="text-sm text-muted">{tr("บันทึกเป็นฉบับร่าง เมื่อพร้อมแล้วให้ผู้ดูแลระบบ (Admin) ตรวจและเผยแพร่")}</p>
            )}
            {error ? (
              <div role="alert" className="rounded-md bg-red/10 px-4 py-3 text-sm text-red-strong">
                <p>{error}</p>
                {conflict ? (
                  <>
                    <p className="mt-1">{tr("ถ้าบันทึกทับ สิ่งที่เขาแก้จะหาย ถ้าไม่แน่ใจ ให้กดยกเลิกแล้วเปิดดูใหม่")}</p>
                    <button type="button" disabled={busy} onClick={() => void save(true)} className={`${btnSmall} mt-3`}>
                      {tr("บันทึกทับ")}
                    </button>
                  </>
                ) : null}
              </div>
            ) : null}
            <div className="flex flex-wrap gap-3 border-t border-line pt-5">
              <button type="submit" disabled={busy} className={btnPrimary}>
                {busy ? tr("กำลังบันทึก...") : tr("บันทึก")}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (conflict) router.refresh(); // ให้รายการด้านล่างเป็นค่าล่าสุดที่คนอื่นแก้
                  ask(null);
                }}
                className={btnSecondary}
              >
                {tr("ยกเลิก")}
              </button>
            </div>
          </div>
        </form>
      ) : null}

      <section aria-labelledby="faq-list-title" className={cardClass}>
        <div className="card-head flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <h2 id="faq-list-title" className="dash-title text-lg">
            <Icon name="faq" size={24} />
            {tr("คำถามทั้งหมด ({n})", { n: faqs.length })}
          </h2>
          {editing ? null : (
            <button type="button" onClick={() => {
                const blank = { ...EMPTY, category: group === "all" ? ("" as const) : group };
                open({ id: null, base: blank, value: blank });
              }} className={btnPrimary}>
              {tr("+ เพิ่มคำถาม")}
            </button>
          )}
        </div>

        {faqs.length === 0 ? (
          <div className="px-6 py-10 text-center text-muted">
            <span className="empty-icon">
              <Icon name="faq" size={30} />
            </span>
            <p>{tr("ยังไม่มีคำถาม เริ่มจากเรื่องที่นักศึกษาใหม่ถามบ่อยที่สุด")}</p>
          </div>
        ) : (
          <div className="space-y-4 p-5">
            {faqs.length > 1 ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="faq-group" className={labelClass}>
                    {tr("หัวข้อ")}
                  </label>
                  <select id="faq-group" value={group} disabled={order !== null} onChange={(e) => setGroup(e.target.value as FaqTopicId | "all")} className={inputClass}>
                    <option value="all">{tr("ทุกหัวข้อ ({n})", { n: faqs.length })}</option>
                    {faqTopicIds.map((id, i) => (
                      <option key={id} value={id}>
                        {id ? `${i + 1}. ` : ""}
                        {faqTopicLabel(id, lang)} ({faqs.filter((f) => f.category === id).length})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="faq-search" className={labelClass}>
                    {tr("ค้นหาคำถาม")}
                  </label>
                  <input id="faq-search" type="search" value={query} disabled={order !== null} onChange={(e) => setQuery(e.target.value)} className={inputClass} autoComplete="off" />
                </div>
              </div>
            ) : null}
            {canPublish && !words.length ? <p className="text-sm text-muted">{group === "all" ? tr("ถ้าต้องการจัดลำดับ ให้เลือกหัวข้อก่อน") : canReorder ? tr("ลำดับในรายการนี้คือลำดับที่นักศึกษาเห็น กดลูกศรเพื่อย้าย แล้วกดบันทึกลำดับ") : null}</p> : null}
            {order ? (
              <div role="status" className="faq-order">
                <p className="min-w-0 flex-1 font-medium">{tr("ยังไม่ได้บันทึกลำดับใหม่")}</p>
                <button
                  type="button"
                  disabled={busy}
                  className={btnAccent}
                  onClick={async () => {
                    if (await run(() => send("/api/admin/faqs/order", "PUT", { ids: sorted.map((f) => f.id) }), tr("บันทึกลำดับแล้ว"))) setOrder(null);
                  }}
                >
                  {tr("บันทึกลำดับ")}
                </button>
                <button type="button" disabled={busy} className={btnSecondary} onClick={() => setOrder(null)}>
                  {tr("ยกเลิก")}
                </button>
              </div>
            ) : null}
            {canReorder ? (
              <ReorderList items={shown} getKey={(f) => f.id} onChange={(next) => {
                  // สลับเฉพาะตำแหน่งของหัวข้อนี้ คำถามหัวข้ออื่นอยู่ที่เดิม
                  const queue = next.map((f) => f.id);
                  setOrder(sorted.map((f) => (f.category === group ? queue.shift()! : f.id)));
                }} label={(i) => tr("คำถามที่ {n}", { n: i + 1 })}>
                {(f) => row(f)}
              </ReorderList>
            ) : (
              shown.map((f) => <div key={f.id}>{row(f)}</div>)
            )}
            {shown.length === 0 ? <p className="py-6 text-center text-muted">{words.length ? tr("ไม่พบคำถามที่ค้นหา") : tr("ยังไม่มีคำถามในหัวข้อนี้")}</p> : null}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={removing !== null}
        title={tr("ลบคำถามนี้ถาวร?")}
        message={tr("“{q}” จะหายไปทันทีและกู้คืนไม่ได้ ถ้าแค่ไม่อยากให้นักศึกษาเห็น ให้กด “ซ่อน” แทน", { q: removing?.question ?? "" })}
        confirmLabel={tr("ลบถาวร")}
        danger
        busy={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          const f = removing;
          if (!f) return;
          const ok = await run(() => send(`/api/admin/faqs/${f.id}`, "DELETE"), tr("ลบคำถามแล้ว"));
          setRemoving(null);
          if (ok && editing?.id === f.id) open(null);
        }}
      />
      <ConfirmDialog
        open={leaving !== null}
        title={tr("ปิดโดยไม่บันทึก?")}
        message={tr("สิ่งที่พิมพ์ไว้ในฟอร์มจะหายไป")}
        confirmLabel={tr("ปิดโดยไม่บันทึก")}
        cancelLabel={tr("อยู่ต่อ")}
        danger
        onCancel={() => setLeaving(null)}
        onConfirm={() => {
          const to = leaving?.href;
          open(leaving?.next ?? null);
          setLeaving(null);
          if (to) router.push(to);
        }}
      />
    </div>
  );
}
