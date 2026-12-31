"use client";

// จัดการบัญชีหลังบ้าน: เพิ่ม แก้ชื่อ/บทบาท ออกรหัสผ่านชั่วคราว ปิด/เปิดบัญชี และลบบัญชีที่ยังไม่เคยใช้
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import { useToast } from "@/components/admin/ToastProvider";
import Icon from "@/components/ui/Icon";
import { badgeClass, btnDangerText, btnPrimary, btnSecondary, btnSmall, cardClass, hintClass, inputClass, labelClass } from "@/components/ui/styles";
import { formatDateTime } from "@/lib/format";
import { initial } from "@/lib/history";
import { useI18n } from "@/lib/i18n/client";
import { trNow, tx } from "@/lib/i18n/tr";
import { ROLE_LABEL, type RoleName } from "@/lib/permissions";
import { NAME_MAX, type NewLogin, type StaffUser } from "@/lib/users";

type Form = { id: string | null; name: string; email: string; role: RoleName };
type Pending = { user: StaffUser; action: "password" | "suspend" | "delete" };

const ROLE_HINT: Record<RoleName, string> = {
  editor: tx("เพิ่มสื่อและ FAQ เป็นฉบับร่าง แก้ฉบับร่างได้ แต่เผยแพร่เองไม่ได้"),
  admin: tx("ทำได้ทุกอย่าง รวมถึงเผยแพร่ ลบ และจัดการผู้ใช้"),
};

async function send(url: string, method: string, body?: unknown): Promise<{ login?: NewLogin }> {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }).catch(() => null);
  if (!res) throw new Error(trNow("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจอินเทอร์เน็ตแล้วลองใหม่"));
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? trNow("ทำรายการไม่สำเร็จ กรุณาลองอีกครั้ง"));
  return data;
}

export default function UserManager({ users, meId, ready }: { users: StaffUser[]; meId: string; ready: boolean }) {
  const { tr, lang } = useI18n();
  const router = useRouter();
  const { toast } = useToast();
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [login, setLogin] = useState<NewLogin | null>(null);
  const topRef = useRef<HTMLDivElement>(null);

  const formKey = form ? (form.id ?? "new") : login ? "login" : null;
  useEffect(() => {
    if (!formKey) return;
    topRef.current?.scrollIntoView({ block: "center" });
    topRef.current?.querySelector<HTMLElement>("[data-focus]")?.focus({ preventScroll: true });
  }, [formKey]);

  const set = (patch: Partial<Form>) => {
    setForm((f) => (f ? { ...f, ...patch } : f));
    setError("");
  };
  const open = (next: Form | null) => {
    setForm(next);
    setLogin(null);
    setError("");
  };

  async function save() {
    if (!form) return;
    if (!form.name.trim() || (!form.id && !form.email.trim())) {
      setError(form.name.trim() ? tr("กรุณาพิมพ์อีเมล") : tr("กรุณาพิมพ์ชื่อ"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { login: created } = form.id ? await send(`/api/admin/users/${form.id}`, "PATCH", { name: form.name, role: form.role }) : await send("/api/admin/users", "POST", { name: form.name, email: form.email, role: form.role });
      open(null);
      if (created) setLogin(created);
      toast(created ? tr("สร้างบัญชีแล้ว") : tr("บันทึกแล้ว"), "success");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : tr("ทำรายการไม่สำเร็จ กรุณาลองอีกครั้ง"));
    } finally {
      setBusy(false);
    }
  }

  async function act(run: () => Promise<{ login?: NewLogin }>, done: string) {
    setBusy(true);
    try {
      const { login: next } = await run();
      if (next) {
        setForm(null);
        setLogin(next);
      }
      toast(done, "success");
      router.refresh();
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : tr("ทำรายการไม่สำเร็จ กรุณาลองอีกครั้ง"), "error");
    } finally {
      setBusy(false);
      setPending(null);
    }
  }

  function confirm() {
    if (!pending) return;
    const { user, action } = pending;
    if (action === "password") void act(() => send(`/api/admin/users/${user.id}/password`, "POST"), tr("ตั้งรหัสผ่านชั่วคราวแล้ว"));
    if (action === "suspend") void act(() => send(`/api/admin/users/${user.id}`, "PATCH", { status: "suspended" }), tr("ปิดบัญชีแล้ว"));
    if (action === "delete") void act(() => send(`/api/admin/users/${user.id}`, "DELETE"), tr("ลบบัญชีแล้ว"));
  }

  async function copy() {
    if (!login) return;
    const text = [tr("บัญชีหลังบ้าน รอบรู้ มจพ."), `${tr("เข้าที่")}: ${window.location.origin}/login (${login.role === "admin" ? "Admin" : "Teacher"})`, `${tr("อีเมล")}: ${login.email}`, `${tr("รหัสผ่านชั่วคราว")}: ${login.password}`, tr("เข้าครั้งแรกแล้วระบบจะให้ตั้งรหัสผ่านใหม่เอง")].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast(tr("คัดลอกแล้ว วางส่งให้เจ้าของบัญชีได้เลย"), "success");
    } catch {
      toast(tr("คัดลอกไม่ได้ กรุณาเลือกข้อความแล้วคัดลอกเอง"), "error");
    }
  }

  const name = pending?.user.name ?? "";
  const dialog = {
    password: { title: tr("ออกรหัสผ่านใหม่ให้ {name}?", { name }), message: tr("รหัสผ่านเดิมจะใช้ไม่ได้ทันที คุณจะได้รหัสผ่านชั่วคราวไปส่งให้เจ้าของบัญชี"), confirm: tr("ออกรหัสผ่านใหม่") },
    suspend: { title: tr("ปิดบัญชี {name}?", { name }), message: tr("เขาจะเข้าหลังบ้านไม่ได้ทันที งานที่เคยทำไว้ยังอยู่ครบ และเปิดบัญชีกลับได้ทุกเมื่อ"), confirm: tr("ปิดบัญชี") },
    delete: { title: tr("ลบบัญชี {name}?", { name }), message: tr("บัญชีนี้ยังไม่เคยแก้อะไรในเว็บ ลบแล้วกู้คืนไม่ได้ ถ้าต้องการใช้อีกต้องสร้างใหม่"), confirm: tr("ลบบัญชี") },
  }[pending?.action ?? "password"];

  return (
    <div className="space-y-6">
      {ready ? null : (
        <section aria-labelledby="key-title" className="rounded-lg border-[1.5px] border-orange-strong bg-surface p-5 text-ink">
          <h2 id="key-title" className="text-lg">
            {tr("ต้องใส่กุญแจลับก่อน จึงจะเพิ่มผู้ใช้หรือตั้งรหัสผ่านได้")}
          </h2>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm">
            <li>{tr("เปิด Supabase → Project Settings → API Keys แล้วคัดลอกกุญแจลับ (ชื่อ secret หรือ service_role)")}</li>
            <li>{tr("เปิดไฟล์ .env.local ในโฟลเดอร์โปรเจกต์ วางต่อท้าย SUPABASE_SERVICE_ROLE_KEY= แล้วบันทึก")}</li>
            <li>{tr("ปิดแล้วเปิด npm run dev ใหม่")}</li>
          </ol>
          <p className="mt-3 text-sm font-semibold text-red-strong">{tr("กุญแจนี้เข้าถึงข้อมูลได้ทั้งหมด ห้ามส่งให้ใคร ห้ามวางในแชต และห้ามอัปขึ้น GitHub")}</p>
          <p className="mt-1 text-sm text-muted">{tr("ระหว่างนี้ยังแก้ชื่อ เปลี่ยนบทบาท และปิดบัญชีได้ตามปกติ")}</p>
        </section>
      )}

      <div ref={topRef}>
        {login ? (
          <section aria-labelledby="login-title" className={cardClass}>
            <div className="card-head px-5 py-4">
              <h2 id="login-title" className="dash-title text-lg">
                <Icon name="key" size={24} />
                {tr("ส่งข้อมูลนี้ให้เจ้าของบัญชี")}
              </h2>
            </div>
            <div className="space-y-4 p-5">
              <dl className="login-info">
                <dt>{tr("เข้าที่หน้า")}</dt>
                <dd>{login.role === "admin" ? "Admin" : "Teacher"}</dd>
                <dt>{tr("อีเมล")}</dt>
                <dd>{login.email}</dd>
                <dt>{tr("รหัสผ่านชั่วคราว")}</dt>
                <dd className="login-pass">{login.password}</dd>
              </dl>
              <p className="text-sm text-ink">{tr("รหัสผ่านนี้แสดงครั้งเดียว ปิดกล่องแล้วดูอีกไม่ได้ เมื่อเข้าครั้งแรกระบบจะให้เจ้าของบัญชีตั้งรหัสผ่านเอง")}</p>
              <div className="flex flex-wrap gap-3">
                <button type="button" data-focus onClick={() => void copy()} className={btnPrimary}>
                  {tr("คัดลอกทั้งหมด")}
                </button>
                <button type="button" onClick={() => setLogin(null)} className={btnSecondary}>
                  {tr("ส่งแล้ว ปิดกล่องนี้")}
                </button>
              </div>
            </div>
          </section>
        ) : null}

        {form ? (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
            className={cardClass}
            aria-labelledby="user-form-title"
          >
            <div className="card-head px-5 py-4">
              <h2 id="user-form-title" className="dash-title text-lg">
                <Icon name="user" size={24} />
                {form.id ? tr("แก้ไขผู้ใช้") : tr("เพิ่มผู้ใช้ใหม่")}
              </h2>
            </div>
            <div className="space-y-5 p-5">
              <div>
                <label htmlFor="user-name" className={labelClass}>
                  {tr("ชื่อ-นามสกุล")} <span className="text-red-strong">*</span>
                </label>
                <input id="user-name" data-focus value={form.name} maxLength={NAME_MAX} required autoComplete="off" onChange={(e) => set({ name: e.target.value })} className={inputClass} />
                <p className={hintClass}>{tr("ชื่อนี้จะแสดงในประวัติการแก้ไข")}</p>
              </div>
              <div>
                <label htmlFor="user-email" className={labelClass}>
                  {tr("อีเมล")} {form.id ? null : <span className="text-red-strong">*</span>}
                </label>
                <input id="user-email" type="email" value={form.email} required readOnly={!!form.id} autoComplete="off" onChange={(e) => set({ email: e.target.value })} className={`${inputClass} ${form.id ? "opacity-60" : ""}`} />
                <p className={hintClass}>{form.id ? tr("เปลี่ยนอีเมลไม่ได้ ถ้าพิมพ์ผิดให้สร้างบัญชีใหม่แล้วลบหรือปิดบัญชีนี้") : tr("ใช้เข้าสู่ระบบ หนึ่งอีเมลใช้ได้หนึ่งบทบาท")}</p>
              </div>
              <fieldset disabled={form.id === meId}>
                <legend className={labelClass}>{tr("บทบาท")}</legend>
                {(["editor", "admin"] as const).map((r) => (
                  <label key={r} className="flex min-h-11 cursor-pointer items-start gap-3 py-1.5">
                    <input type="radio" name="user-role" checked={form.role === r} onChange={() => set({ role: r })} className="size-5 accent-navy" />
                    <span>
                      <span className="block font-medium text-ink">{tr(ROLE_LABEL[r])}</span>
                      <span className="block text-sm text-muted">{tr(ROLE_HINT[r])}</span>
                    </span>
                  </label>
                ))}
                {form.id === meId ? <p className={hintClass}>{tr("เปลี่ยนบทบาทของตัวเองไม่ได้")}</p> : null}
              </fieldset>
              {error ? (
                <p role="alert" className="rounded-md bg-red/10 px-4 py-3 text-sm text-red-strong">
                  {error}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-3 border-t border-line pt-5">
                <button type="submit" disabled={busy} className={btnPrimary}>
                  {busy ? tr("กำลังบันทึก...") : form.id ? tr("บันทึก") : tr("สร้างบัญชี")}
                </button>
                <button type="button" disabled={busy} onClick={() => open(null)} className={btnSecondary}>
                  {tr("ยกเลิก")}
                </button>
              </div>
            </div>
          </form>
        ) : null}
      </div>

      <section aria-labelledby="users-title" className={cardClass}>
        <div className="card-head flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <h2 id="users-title" className="dash-title text-lg">
            <Icon name="users" size={24} />
            {tr("ผู้ใช้ทั้งหมด ({n})", { n: users.length })}
          </h2>
          {ready && !form && !login ? (
            <button type="button" onClick={() => open({ id: null, name: "", email: "", role: "editor" })} className={btnPrimary}>
              {tr("+ เพิ่มผู้ใช้")}
            </button>
          ) : null}
        </div>
        <ul className="space-y-4 p-5">
          {users.map((u) => {
            const me = u.id === meId;
            const off = u.status === "suspended";
            return (
              <li key={u.id} className="faq-row">
                <div className="user-who">
                  <span aria-hidden="true" className={`user-face ${off ? "opacity-60" : ""}`}>
                    {initial(u.name || u.email)}
                  </span>
                  <div className="min-w-0">
                    <h3 className="break-words text-base font-semibold text-navy">
                      {u.name || "–"} {me ? <span className="text-sm font-medium text-muted">({tr("คุณ")})</span> : null}
                    </h3>
                    <p className="break-words text-sm text-muted">{u.email}</p>
                    <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
                      <span className={`${badgeClass} bg-tint text-navy`}>{u.role === "admin" ? "Admin" : "Teacher"}</span>
                      {off ? <span className={`${badgeClass} bg-red/10 text-red-strong`}>{tr("ปิดบัญชีอยู่")}</span> : null}
                      {u.lastSignIn === undefined ? null : <span>{u.lastSignIn ? tr("เข้าล่าสุด {time}", { time: formatDateTime(u.lastSignIn, lang) }) : tr("ยังไม่เคยเข้าใช้")}</span>}
                    </p>
                  </div>
                </div>
                <div className="faq-actions">
                  <button type="button" disabled={busy} onClick={() => open({ id: u.id, name: u.name, email: u.email, role: u.role })} className={btnSmall} aria-label={tr("แก้ไข “{q}”", { q: u.name })}>
                    {tr("แก้ไข")}
                  </button>
                  {me ? (
                    <Link href="/admin/reset-password" className={btnSmall}>
                      {tr("เปลี่ยนรหัสผ่านของฉัน")}
                    </Link>
                  ) : (
                    <>
                      {ready && !off ? (
                        <button type="button" disabled={busy} onClick={() => setPending({ user: u, action: "password" })} className={btnSmall} aria-label={tr("ออกรหัสผ่านใหม่ให้ {name}", { name: u.name })}>
                          {tr("ออกรหัสผ่านใหม่")}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => (off ? void act(() => send(`/api/admin/users/${u.id}`, "PATCH", { status: "active" }), tr("เปิดบัญชีแล้ว")) : setPending({ user: u, action: "suspend" }))}
                        className={off ? btnSmall : btnDangerText}
                        aria-label={off ? tr("เปิดบัญชี {name}", { name: u.name }) : tr("ปิดบัญชี {name}", { name: u.name })}
                      >
                        {off ? tr("เปิดบัญชี") : tr("ปิดบัญชี")}
                      </button>
                      {ready && !u.hasHistory ? (
                        <button type="button" disabled={busy} onClick={() => setPending({ user: u, action: "delete" })} className={btnDangerText} aria-label={tr("ลบ “{q}”", { q: u.name })}>
                          {tr("ลบ")}
                        </button>
                      ) : null}
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <ConfirmDialog open={pending !== null} title={dialog.title} message={dialog.message} confirmLabel={dialog.confirm} danger={pending?.action !== "password"} busy={busy} onCancel={() => setPending(null)} onConfirm={confirm} />
    </div>
  );
}
