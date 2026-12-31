import AdminPageHeader from "@/components/admin/PageHeader";
import PlaylistManager, { type Playlist, type PlaylistMedia } from "@/components/admin/PlaylistManager";
import { cardClass } from "@/components/ui/styles";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

import { getTr } from "@/lib/i18n/server";
export async function generateMetadata() {
  const tr = await getTr();
  return { title: tr("จัดการ Playlist | รอบรู้ มจพ.") };
}

export default async function PlaylistsPage() {
  const tr = await getTr();
  await requirePermission("playlists.manage");
  const supabase = await createClient();
  const [playlistResult, mediaResult, itemResult] = await Promise.all([
    supabase.from("playlists").select("id, name, is_home, created_at").order("created_at", { ascending: true }),
    supabase
      .from("media")
      .select("id, episode_no, title, status, deleted_at")
      .is("deleted_at", null)
      .order("episode_no", { ascending: true }),
    supabase.from("playlist_items").select("playlist_id, media_id, sort_order"),
  ]);

  const error = playlistResult.error || mediaResult.error || itemResult.error;
  const allMedia: PlaylistMedia[] = mediaResult.data ?? [];
  const mediaById = new Map(allMedia.map((item) => [item.id, item]));
  const items = itemResult.data ?? [];
  const playlists: Playlist[] = (playlistResult.data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    is_home: row.is_home,
    items: items
      .filter((item) => item.playlist_id === row.id)
      .sort((a, b) => a.sort_order - b.sort_order)
      .flatMap((item) => {
        const media = mediaById.get(item.media_id);
        return media ? [media] : [];
      }),
  }));

  return (
    <div>
      <AdminPageHeader
        icon="playlist"
        title={tr("จัดการ Playlist")}
        description={tr("จัดกลุ่มและเรียงลำดับหัวข้อ เลือกชุดที่แสดงบนหน้าแรกได้หนึ่งชุด")}
      />

      {error ? (
        <p role="alert" className={`${cardClass} mb-6 border-red/30 bg-red/5 p-4 text-red-strong`}>
          {tr("โหลดข้อมูล Playlist ไม่สำเร็จ กรุณาตรวจการเชื่อมต่อ Supabase และสิทธิ์ของบัญชี")}
        </p>
      ) : (
        <PlaylistManager playlists={playlists} media={allMedia} />
      )}
    </div>
  );
}
