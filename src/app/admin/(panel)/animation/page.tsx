import AdminPageHeader from "@/components/admin/PageHeader";
import ClipLibrary, { type ClipCard } from "@/components/admin/ClipLibrary";
import { BUILTIN_CLIP, isMissingTable, type ClipRow } from "@/lib/animation-config";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

import { getTr } from "@/lib/i18n/server";
export async function generateMetadata() {
  const tr = await getTr();
  return { title: tr("แอนิเมชัน | FRESHY QUEST") };
}

export default async function AnimationLibraryPage() {
  const tr = await getTr();
  await requirePermission("animation.manage");
  const supabase = await createClient();
  const [clipsResult, draftsResult] = await Promise.all([
    supabase
      .from("animation_clips")
      .select("id, slug, title, html_path, file_size, created_at, updated_at")
      .order("created_at", { ascending: false })
      .returns<ClipRow[]>(),
    supabase.from("animation_drafts").select("key, code, updated_at"),
  ]);

  // ยังไม่ได้รัน SQL: ยังเปิดคลิปตัวอย่างของระบบได้ แต่เพิ่มคลิปใหม่ไม่ได้ (แจ้งในหน้า)
  const missingTable = isMissingTable(clipsResult.error);
  const loadFailed = !!clipsResult.error && !missingTable;

  const drafts = new Map<string, { shots: number; updatedAt: string }>();
  for (const d of draftsResult.data ?? []) {
    const code = d.code && typeof d.code === "object" ? Object.keys(d.code as Record<string, unknown>).length : 0;
    drafts.set(d.key, { shots: code, updatedAt: d.updated_at });
  }

  const toCard = (c: { slug: string; title: string; size: number | null; builtin: boolean }): ClipCard => ({
    ...c,
    editedShots: drafts.get(c.slug)?.shots ?? 0,
    editedAt: drafts.get(c.slug)?.updatedAt ?? null,
  });

  const clips: ClipCard[] = [
    toCard({ slug: BUILTIN_CLIP.slug, title: BUILTIN_CLIP.title, size: null, builtin: true }),
    ...(clipsResult.data ?? []).map((c) => toCard({ slug: c.slug, title: c.title, size: c.file_size, builtin: false })),
  ];

  return (
    <div>
      <AdminPageHeader
        title={tr("แอนิเมชัน")}
        description={tr("เครื่องมือแก้ไขคลิปแอนิเมชันของโครงการ เลือกคลิปที่ต้องการ แก้ไข ส่งออกเป็นวิดีโอ MP4 แล้วอัปโหลดเข้าคลังสื่อ")}
      />
      <ClipLibrary
        clips={clips}
        existingSlugs={clips.map((c) => c.slug)}
        missingTable={missingTable}
        loadFailed={loadFailed}
      />
    </div>
  );
}
