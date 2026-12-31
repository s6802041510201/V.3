// ผู้ใช้: ใครเข้าหลังบ้านได้บ้าง และได้สิทธิ์แค่ไหน (Admin เท่านั้น)
import AdminPageHeader from "@/components/admin/PageHeader";
import UserManager from "@/components/admin/UserManager";
import { requirePermission } from "@/lib/auth";
import { getTr } from "@/lib/i18n/server";
import type { RoleName } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import type { StaffUser, UserStatus } from "@/lib/users";
import { hasServiceKey, lastSignIns } from "@/lib/users-admin";

export async function generateMetadata() {
  const tr = await getTr();
  return { title: tr("ผู้ใช้ | รอบรู้ มจพ.") };
}

type Row = { id: string; email: string; name: string; status: UserStatus; roles: { name: RoleName } | null };

export default async function UsersPage() {
  const tr = await getTr();
  const me = await requirePermission("users.manage");
  const supabase = await createClient();
  const [{ data, error }, signIns] = await Promise.all([supabase.from("profiles").select("id,email,name,status,roles(name)").order("role_id").order("created_at").returns<Row[]>(), lastSignIns()]);
  const users: StaffUser[] = await Promise.all(
    (data ?? []).map(async ({ roles, ...u }) => {
      const { count, error: countError } = await supabase.from("audit_logs").select("id", { count: "exact", head: true }).eq("actor_id", u.id);
      return { ...u, role: roles?.name ?? "editor", lastSignIn: signIns ? (signIns.get(u.id) ?? null) : undefined, hasHistory: !!countError || !!count };
    }),
  );

  return (
    <div>
      <AdminPageHeader icon="users" title={tr("ผู้ใช้")} description={tr("กำหนดว่าใครเข้าหลังบ้านได้ และทำอะไรได้บ้าง นักศึกษาดูเว็บได้เลยโดยไม่ต้องมีบัญชี")} />
      {error ? (
        <p role="alert" className="rounded-lg bg-red/10 px-5 py-4 text-sm text-red-strong">
          {tr("โหลดรายการไม่สำเร็จ กรุณาลองรีเฟรชหน้า")}
        </p>
      ) : (
        <UserManager users={users} meId={me.id} ready={hasServiceKey()} />
      )}
    </div>
  );
}
