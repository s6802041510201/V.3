// ข้อมูลที่แดชบอร์ดใช้จากตารางหัวข้อ
import type { LiveState } from "@/lib/format";

export type DashRow = {
  id: string;
  episode_no: number;
  title: string;
  live_state: LiveState;
  cover_path: string | null;
  updated_at: string;
  updated_by: string | null;
  video_169_path: string | null;
  video_916_path: string | null;
  clip_id?: string | null;
};

/** มีคลิปให้นักศึกษาดูจริง (คลิป .html ต้องเคยกด "บันทึกคลิป") */
export const watchable = (row: DashRow, savedClips: ReadonlySet<string>): boolean =>
  !!(row.video_169_path || row.video_916_path || (row.clip_id && savedClips.has(row.clip_id)));
