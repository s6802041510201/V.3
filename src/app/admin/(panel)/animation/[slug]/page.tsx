import { notFound } from "next/navigation";
import AdminPageHeader from "@/components/admin/PageHeader";
import AnimationStudio, { type MediaOption } from "@/components/admin/AnimationStudio";
import { BUILTIN_CLIP, SLUG_RE, isMissingTable, parseStoredCode, type ClipRow } from "@/lib/animation-config";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

import { getTr } from "@/lib/i18n/server";
export async function generateMetadata() {
  const tr = await getTr();
  return { title: tr("แก้ไขคลิปแอนิเมชัน | FRESHY QUEST") };
}

export default async function AnimationClipPage({ params }: { params: Promise<{ slug: string }> }) {
  const tr = await getTr();
  await requirePermission("animation.manage");
  const { slug } = await params;
  if (!SLUG_RE.test(slug) || slug.length > 60) notFound();

  const supabase = await createClient();

  let title: string = BUILTIN_CLIP.title;
  let htmlPath: string | null = null;
  if (slug !== BUILTIN_CLIP.slug) {
    const { data: clip, error } = await supabase
      .from("animation_clips")
      .select("id, slug, title, html_path, file_size, created_at, updated_at")
      .eq("slug", slug)
      .maybeSingle<ClipRow>();
    if (error && !isMissingTable(error)) throw new Error(tr("โหลดรายการคลิปไม่สำเร็จ"));
    if (!clip) notFound();
    title = clip.title;
    htmlPath = clip.html_path;
  }

  const [draftResult, mediaResult] = await Promise.all([
    supabase.from("animation_drafts").select("code, updated_at").eq("key", slug).maybeSingle(),
    supabase
      .from("media")
      .select("id, episode_no, slug, title, video_169_path")
      .is("deleted_at", null)
      .order("episode_no", { ascending: true }),
  ]);

  // ยังไม่ได้รัน SQL ของตารางโค้ดที่แก้: ยังแก้และส่งออกวิดีโอได้ แต่บันทึกโค้ดขึ้นฐานข้อมูลไม่ได้ (แจ้งในหน้า)
  const storageReady = !draftResult.error;
  const missingTable = isMissingTable(draftResult.error);
  const media: MediaOption[] = mediaResult.data ?? [];

  return (
    <div>
      <AdminPageHeader
        back={{ href: "/admin/animation", label: tr("กลับรายการคลิป") }}
        title={title}
        description={tr("ทำตามลำดับ 3 ขั้นตอนด้านล่าง ถ้าไม่ต้องการแก้คลิป ข้ามขั้นที่ 1 ไปส่งออกได้เลย")}
      />
      <AnimationStudio
        clip={{ slug, title, htmlPath }}
        initialCode={parseStoredCode(draftResult.data?.code)}
        savedAt={draftResult.data?.updated_at ?? null}
        storageReady={storageReady}
        missingTable={missingTable}
        media={media}
      />
    </div>
  );
}
