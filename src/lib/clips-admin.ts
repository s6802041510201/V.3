import "server-only";
// ฝั่งเซิร์ฟเวอร์ของคลิปและถังขยะ (ชั้นสุดท้ายของสิทธิ์คือ RLS และ trigger ใน supabase/patches/clips.sql)
import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { CLIP_BUCKET, CLIP_COLUMNS, type ClipRow, sourcePath, trashCutoff, versionOf, versionPaths } from "@/lib/clips";
import { getTr } from "@/lib/i18n/server";
import type { Tr } from "@/lib/i18n/tr";
import { can, type Permission } from "@/lib/permissions";
import { BUCKET } from "@/lib/storage";
import { createClient } from "@/lib/supabase/server";

export type Db = Awaited<ReturnType<typeof createClient>>;

export async function staffApi(permission: Permission): Promise<{ tr: Tr; db: Db; denied?: never } | { denied: NextResponse }> {
  const tr = await getTr();
  const profile = await getCurrentProfile();
  if (!profile) return { denied: NextResponse.json({ error: tr("กรุณาเข้าสู่ระบบ") }, { status: 401 }) };
  if (!can(profile.role, permission)) return { denied: NextResponse.json({ error: tr("บัญชีนี้ไม่มีสิทธิ์ทำรายการนี้") }, { status: 403 }) };
  return { tr, db: await createClient() };
}

/** ชื่อคนที่บันทึกล่าสุด ไว้บอกตอนแก้ชนกัน */
export async function staffName(db: Db, id: string | null): Promise<string | null> {
  if (!id) return null;
  const { data } = await db.rpc("staff_name", { p_id: id });
  return typeof data === "string" && data ? data : null;
}

export async function getClip(db: Db, id: string | null | undefined): Promise<ClipRow | null> {
  if (!id) return null;
  const { data } = await db.from("clips").select(CLIP_COLUMNS).eq("id", id).maybeSingle<ClipRow>();
  return data;
}

/** คลิปที่ยังไม่ได้อยู่ในหัวข้อไหน เลือกมาใช้ได้ (คืน null ถ้ายังไม่ได้รัน clips.sql) */
export async function getUnusedClips(db: Db): Promise<ClipRow[] | null> {
  const { data, error } = await db.from("clips").select(CLIP_COLUMNS).not("unused_at", "is", null).order("unused_at", { ascending: false }).overrideTypes<ClipRow[]>();
  return error ? null : data;
}

/** ลบคลิปที่ไม่ได้ใช้พร้อมไฟล์ (ฐานข้อมูลไม่ยอมลบคลิปที่ยังอยู่ในหัวข้อ) */
export async function purgeClip(db: Db, clip: ClipRow): Promise<boolean> {
  const files = [clip.source_path, clip.published_path, clip.project_path].filter((p): p is string => !!p);
  // คลิป ICIT ที่มากับเว็บเก็บแถวไว้ใช้เป็นต้นแบบ ล้างแค่งานที่แก้
  const { data } = clip.builtin
    ? await db.from("clips").update({ published_path: null, project_path: null }).eq("id", clip.id).select("id")
    : await db.from("clips").delete().eq("id", clip.id).select("id");
  if (!data?.length) return false;
  if (files.length) await db.storage.from(CLIP_BUCKET).remove(files);
  return true;
}

/** ลบไฟล์ในบัคเก็ต media ที่ไม่มีหัวข้อไหนใช้แล้ว (สำเนาของหัวข้อใช้ไฟล์ MP4 ร่วมกัน) */
export async function removeUnusedMedia(db: Db, paths: (string | null)[]): Promise<void> {
  const wanted = paths.filter((p): p is string => !!p);
  if (!wanted.length) return;
  const { data, error } = await db.from("media").select("video_169_path,video_916_path,subtitle_path,cover_path");
  if (error) return;
  const used = new Set(data.flatMap((m) => Object.values(m)));
  const free = wanted.filter((p) => !used.has(p));
  if (free.length) await db.storage.from(BUCKET).remove(free);
}

type Trashed = { id: string; clip_id?: string | null; video_169_path: string | null; video_916_path: string | null; subtitle_path: string | null; cover_path: string | null };

/** ลบหัวข้อในถังขยะถาวร พร้อมคลิปและไฟล์ */
export async function purgeMedia(db: Db, id: string): Promise<boolean> {
  const { data: row } = await db.from("media").delete().eq("id", id).not("deleted_at", "is", null).select("*").maybeSingle<Trashed>();
  if (!row) return false;
  const clip = await getClip(db, row.clip_id);
  if (clip) await purgeClip(db, clip);
  await removeUnusedMedia(db, [row.video_169_path, row.video_916_path, row.subtitle_path, row.cover_path]);
  return true;
}

/**
 * ลบของที่ครบ 30 วัน เรียกตอน Admin เปิดคลังสื่อหรือถังขยะ (ไม่ต้องใช้บริการตั้งเวลาที่อาจมีค่าใช้จ่าย)
 * ไม่ทำอะไรถ้ายังไม่ได้รัน clips.sql และไม่ทำให้หน้าพังถ้าลบไม่สำเร็จ
 */
export async function purgeExpired(db: Db): Promise<void> {
  try {
    const cutoff = trashCutoff();
    const { data: clips, error } = await db.from("clips").select(CLIP_COLUMNS).eq("builtin", false).lt("unused_at", cutoff).overrideTypes<ClipRow[]>();
    if (error) return;
    const { data: media } = await db.from("media").select("id").lt("deleted_at", cutoff).overrideTypes<{ id: string }[]>();
    for (const m of media ?? []) await purgeMedia(db, m.id);
    for (const c of clips) await purgeClip(db, c);
  } catch {
    // ครั้งหน้าที่เปิดหน้านี้จะลองใหม่
  }
}

/** ไฟล์อยู่ในบัคเก็ต clips ครบทุกไฟล์ */
export async function filesExist(db: Db, paths: string[]): Promise<boolean> {
  const found = await Promise.all(
    paths.map(async (p) => {
      const cut = p.lastIndexOf("/");
      const { data } = await db.storage.from(CLIP_BUCKET).list(p.slice(0, cut), { search: p.slice(cut + 1) });
      return !!data?.some((f) => f.name === p.slice(cut + 1));
    }),
  );
  return !found.includes(false);
}

/** คัดลอกคลิปพร้อมไฟล์เป็นคลิปใหม่ คืนรหัสคลิปใหม่ */
export async function copyClip(db: Db, clip: ClipRow): Promise<string | null> {
  const id = crypto.randomUUID();
  const next = clip.published_path ? versionPaths(id, versionOf(clip.published_path)) : { published_path: null, project_path: null };
  const pairs: [string | null, string | null][] = [
    [clip.source_path, clip.source_path && sourcePath(id)],
    [clip.published_path, next.published_path],
    [clip.project_path, next.project_path],
  ];
  const store = db.storage.from(CLIP_BUCKET);
  const made: string[] = [];
  for (const [from, to] of pairs) {
    if (!from || !to) continue;
    if ((await store.copy(from, to)).error) {
      if (made.length) await store.remove(made);
      return null;
    }
    made.push(to);
  }
  const { error } = await db.from("clips").insert({ id, title: clip.title, source_path: clip.source_path && sourcePath(id), ...next, scenes: clip.scenes, duration_sec: clip.duration_sec });
  if (error && made.length) await store.remove(made);
  return error ? null : id;
}
