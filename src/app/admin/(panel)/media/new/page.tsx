import AdminPageHeader from "@/components/admin/PageHeader";
import MediaForm from "@/components/admin/MediaForm";
import { EMPTY_MEDIA } from "@/lib/media-form";
import { requirePermission } from "@/lib/auth";
import { getUnusedClips } from "@/lib/clips-admin";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

import { getTr } from "@/lib/i18n/server";
export async function generateMetadata() {
  const tr = await getTr();
  return { title: tr("เพิ่มสื่อ | รอบรู้ มจพ.") };
}

export default async function NewMediaPage() {
  const tr = await getTr();
  const profile = await requirePermission("media.create");
  const unused = await getUnusedClips(await createClient());
  return (
    <div>
      <AdminPageHeader
        icon="plus"
        title={tr("เพิ่มสื่อ")}
        description={tr("กรอกข้อมูลสื่อใหม่ บันทึกเป็นฉบับร่างก่อน แล้วค่อยเผยแพร่หรือตั้งเวลาเมื่อพร้อม")}
        back={{ href: "/admin/media", label: tr("กลับคลังสื่อ") }}
      />
      <MediaForm mode="create" initial={EMPTY_MEDIA} canPublish={can(profile.role, "media.publish")} clips={unused ? { current: null, unused } : null} />
    </div>
  );
}
