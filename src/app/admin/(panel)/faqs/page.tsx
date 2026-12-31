// คำถามที่พบบ่อย (FAQ): เพิ่ม แก้ ลบ จัดลำดับ และเลือกว่าจะให้นักศึกษาเห็นข้อไหน
import FaqManager, { type FaqTopic } from "@/components/admin/FaqManager";
import AdminPageHeader from "@/components/admin/PageHeader";
import { requirePermission } from "@/lib/auth";
import type { Faq } from "@/lib/faq";
import { faqTopicId } from "@/lib/faq-topics";
import { getTr } from "@/lib/i18n/server";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  const tr = await getTr();
  return { title: tr("FAQ | รอบรู้ มจพ.") };
}

export default async function FaqsPage() {
  const tr = await getTr();
  const profile = await requirePermission("faqs.edit");
  const supabase = await createClient();
  const [faqs, topics] = await Promise.all([
    supabase.from("faqs").select("id,question,answer,category,media_id,is_published,sort_order").order("sort_order").order("created_at").returns<Faq[]>(),
    supabase.from("media_with_state").select("id,episode_no,title,live_state").is("deleted_at", null).order("episode_no").returns<FaqTopic[]>(),
  ]);

  return (
    <div>
      <AdminPageHeader icon="faq" title={tr("คำถามที่พบบ่อย (FAQ)")} description={tr("คำถามและคำตอบสั้น ๆ ที่นักศึกษาเห็นและค้นหาได้ในหน้า “ค้นหา / FAQ”")} />
      {faqs.error ? (
        <p role="alert" className="rounded-lg bg-red/10 px-5 py-4 text-sm text-red-strong">
          {tr("โหลดรายการไม่สำเร็จ กรุณาลองรีเฟรชหน้า")}
        </p>
      ) : (
        <FaqManager faqs={(faqs.data ?? []).map((f) => ({ ...f, category: faqTopicId(f.category) }))} topics={topics.data ?? []} canPublish={can(profile.role, "faqs.publish")} />
      )}
    </div>
  );
}
