// แก้คลิปของหัวข้อจากช่องกรอก แล้วบันทึกกลับเข้าหัวข้อ (เข้าจากปุ่ม "แก้คลิป" ในหน้าหัวข้อ)
import { notFound } from "next/navigation";
import AdminPageHeader from "@/components/admin/PageHeader";
import Clip3DEditor from "@/components/slides/Clip3DEditor";
import { requirePermission } from "@/lib/auth";
import { versionOf } from "@/lib/clips";
import { getClip, staffName } from "@/lib/clips-admin";
import { getTr } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  const tr = await getTr();
  return { title: tr("แก้ไขคลิป | รอบรู้ มจพ.") };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Row = { id: string; title: string; clip_id?: string | null; status: string; live_state: string };

export default async function EditClipPage({ params }: { params: Promise<{ id: string }> }) {
  const tr = await getTr();
  const profile = await requirePermission("media.edit");
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const db = await createClient();
  const { data: topic } = await db.from("media_with_state").select("*").eq("id", id).maybeSingle<Row>();
  const clip = topic && topic.live_state !== "deleted" ? await getClip(db, topic.clip_id) : null;
  if (!topic || !clip) notFound();
  const lockedForEditor = profile.role === "editor" && topic.status !== "draft";

  return (
    <div>
      <AdminPageHeader
        icon="film"
        back={{ href: `/admin/media/${id}`, label: tr("กลับหน้าหัวข้อ") }}
        title={tr("แก้ไขคลิป: {title}", { title: topic.title })}
        description={tr("แก้แล้วเห็นผลบนจอทันที เสร็จแล้วกดบันทึกคลิป")}
      />
      {lockedForEditor ? (
        <p className="rounded-md border border-orange/40 bg-orange/10 px-4 py-3 text-sm text-ink">
          {tr("สื่อนี้ตั้งเวลาหรือเผยแพร่แล้ว บทบาท Teacher แก้ไขได้เฉพาะสื่อที่เป็นฉบับร่าง กรุณาแจ้งผู้ดูแลระบบ (Admin) หากต้องการแก้ไข")}
        </p>
      ) : (
        <Clip3DEditor
          key={clip.id}
          topic={{ id, live: topic.live_state === "live" }}
          latest={{ clip, version: versionOf(clip.published_path), by: await staffName(db, clip.updated_by), at: clip.saved_at }}
        />
      )}
    </div>
  );
}
