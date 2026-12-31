import Link from "next/link";
import { notFound } from "next/navigation";
import MediaForm, { type MediaFormInitial } from "@/components/admin/MediaForm";
import AdminPageHeader from "@/components/admin/PageHeader";
import { DeleteMediaButton } from "@/components/admin/MediaRowActions";
import { btnAccent, btnSecondary } from "@/components/ui/styles";
import { requirePermission } from "@/lib/auth";
import { getClip, getUnusedClips } from "@/lib/clips-admin";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

import { getTr } from "@/lib/i18n/server";
export async function generateMetadata() {
  const tr = await getTr();
  return { title: tr("แก้ไขสื่อ | รอบรู้ มจพ.") };
}

type Row = MediaFormInitial & { id: string; deleted_at: string | null };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditMediaPage({ params }: { params: Promise<{ id: string }> }) {
  const tr = await getTr();
  const profile = await requirePermission("media.view");
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();

  const supabase = await createClient();
  const { data: media } = await supabase.from("media").select("*").eq("id", id).maybeSingle<Row>();
  if (!media || media.deleted_at) notFound();

  const [clip, unused] = await Promise.all([getClip(supabase, media.clip_id), getUnusedClips(supabase)]);
  const canEdit = can(profile.role, "media.edit");
  // Editor แก้ได้เฉพาะฉบับร่าง (ฐานข้อมูลและ API บังคับซ้ำ)
  const lockedForEditor = profile.role === "editor" && media.status !== "draft";

  return (
    <div>
      <AdminPageHeader
        icon="library"
        back={{ href: "/admin/media", label: tr("กลับคลังสื่อ") }}
        title={
          <>
            {tr("หัวข้อ {episode_no}: {title}", { episode_no: media.episode_no, title: media.title })}
          </>
        }
        actions={
          <>
            {clip && canEdit && !lockedForEditor ? (
              <Link href={`/admin/media/${media.id}/clip`} className={btnAccent}>
                {tr("แก้ไขคลิป")}
              </Link>
            ) : null}
            <Link href={`/admin/media/${media.id}/preview`} className={btnSecondary}>
              {tr("ดูตัวอย่างหน้านักศึกษา")}
            </Link>
            {can(profile.role, "media.delete") ? <DeleteMediaButton id={media.id} title={media.title} /> : null}
          </>
        }
      />

      {lockedForEditor || !canEdit ? (
        <p className="rounded-md border border-orange/40 bg-orange/10 px-4 py-3 text-sm text-ink">
          {lockedForEditor
            ? tr("สื่อนี้ตั้งเวลาหรือเผยแพร่แล้ว บทบาท Teacher แก้ไขได้เฉพาะสื่อที่เป็นฉบับร่าง กรุณาแจ้งผู้ดูแลระบบ (Admin) หากต้องการแก้ไข")
            : tr("บัญชีนี้ไม่มีสิทธิ์แก้ไขสื่อ")}
        </p>
      ) : (
        <MediaForm mode="edit" initial={media} canPublish={can(profile.role, "media.publish")} clips={unused && media.clip_id !== undefined ? { current: clip, unused } : null} />
      )}
    </div>
  );
}
