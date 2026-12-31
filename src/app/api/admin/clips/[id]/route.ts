// GET    /api/admin/clips/:id ใครบันทึกล่าสุดเมื่อไร (ตรวจก่อนอัปโหลดว่ามีคนอื่นบันทึกไปแล้วหรือยัง)
// PATCH  /api/admin/clips/:id บันทึกคลิป (Admin, Teacher เฉพาะหัวข้อฉบับร่าง) ถ้ามีคนอื่นบันทึกไปก่อนตอบ 409
// DELETE /api/admin/clips/:id ลบคลิปที่ไม่ได้ใช้ถาวร (Admin)
import { NextResponse } from "next/server";
import { z } from "zod";
import { AUTO_COVER_RE, CLIP_BUCKET, CLIP_COLUMNS, type ClipRow, VERSION_RE, versionOf, versionPaths } from "@/lib/clips";
import { type Db, filesExist, getClip, purgeClip, removeUnusedMedia, staffApi, staffName } from "@/lib/clips-admin";
import { mapDbError } from "@/lib/media-server";

const schema = z.object({
  version: z.string().regex(VERSION_RE),
  /** เวอร์ชันที่คนนี้เปิดมาแก้ ("" = ยังไม่เคยมีใครบันทึก) */
  base: z.union([z.literal(""), z.string().regex(VERSION_RE)]),
  scenes: z.number().int().min(1).max(999),
  seconds: z.number().int().min(0).max(7200),
  cover: z.string().regex(AUTO_COVER_RE).nullable(),
});
type Ctx = { params: Promise<{ id: string }> };

const saved = async (db: Db, clip: ClipRow) => ({ clip, version: versionOf(clip.published_path), by: await staffName(db, clip.updated_by), at: clip.saved_at });

export async function GET(_request: Request, { params }: Ctx) {
  const auth = await staffApi("media.view");
  if (auth.denied) return auth.denied;
  const id = z.string().uuid().safeParse((await params).id);
  const clip = id.success ? await getClip(auth.db, id.data) : null;
  if (!clip) return NextResponse.json({ error: auth.tr("ไม่พบคลิปนี้") }, { status: 404 });
  return NextResponse.json(await saved(auth.db, clip));
}

export async function PATCH(request: Request, { params }: Ctx) {
  const auth = await staffApi("media.edit");
  if (auth.denied) return auth.denied;
  const { tr, db } = auth;
  const id = z.string().uuid().safeParse((await params).id);
  const input = schema.safeParse(await request.json().catch(() => null));
  if (!id.success || !input.success) return NextResponse.json({ error: tr("ข้อมูลไม่ถูกต้อง") }, { status: 400 });
  const v = input.data;

  const old = await getClip(db, id.data);
  if (!old) return NextResponse.json({ error: tr("ไม่พบคลิปนี้") }, { status: 404 });
  const paths = versionPaths(old.id, v.version);
  if (!(await filesExist(db, [paths.published_path, paths.project_path])))
    return NextResponse.json({ error: tr("อัปโหลดไฟล์ไม่ครบ ลองบันทึกอีกครั้ง") }, { status: 400 });

  // บันทึกได้เฉพาะเมื่อฉบับในระบบยังเป็นฉบับที่เปิดมาแก้ (ตรวจในคำสั่งเดียวกับที่บันทึก จึงไม่มีช่วงให้ทับกัน)
  const update = db.from("clips").update({ ...paths, scenes: v.scenes, duration_sec: v.seconds }).eq("id", old.id);
  const { data, error } = await (v.base ? update.eq("published_path", versionPaths(old.id, v.base).published_path) : update.is("published_path", null))
    .select(CLIP_COLUMNS)
    .maybeSingle<ClipRow>();
  if (error) {
    const m = mapDbError(error);
    return NextResponse.json({ error: tr(m.message) }, { status: m.status });
  }
  if (!data) {
    const now = await getClip(db, old.id);
    if (now && versionOf(now.published_path) !== v.base) return NextResponse.json({ error: "", conflict: true, ...(await saved(db, now)) }, { status: 409 });
    return NextResponse.json({ error: tr("บันทึกไม่สำเร็จ ลองอีกครั้ง") }, { status: 400 });
  }

  // ความยาวและภาพปกของหัวข้อตามคลิป (ภาพปกที่คนเลือกเองไม่เปลี่ยน)
  const { data: topic } = await db.from("media").select("id,cover_path").eq("clip_id", old.id).maybeSingle<{ id: string; cover_path: string | null }>();
  const useCover = !!v.cover && !!topic && (!topic.cover_path || AUTO_COVER_RE.test(topic.cover_path));
  if (topic) await db.from("media").update({ duration_sec: v.seconds, ...(useCover ? { cover_path: v.cover } : {}) }).eq("id", topic.id);

  // ลบฉบับเก่าเพื่อคืนพื้นที่ 1 GB ของแบบฟรี (ลบไม่ได้ก็ไม่กระทบการบันทึก)
  const stale = [old.published_path, old.project_path].filter((p): p is string => !!p);
  if (stale.length) await db.storage.from(CLIP_BUCKET).remove(stale);
  if (useCover) await removeUnusedMedia(db, [topic.cover_path]);
  return NextResponse.json({ ok: true, ...(await saved(db, data)) });
}

export async function DELETE(_request: Request, { params }: Ctx) {
  const auth = await staffApi("media.delete");
  if (auth.denied) return auth.denied;
  const id = z.string().uuid().safeParse((await params).id);
  const clip = id.success ? await getClip(auth.db, id.data) : null;
  if (!clip || clip.builtin || !clip.unused_at || !(await purgeClip(auth.db, clip))) return NextResponse.json({ error: auth.tr("ลบคลิปไม่สำเร็จ") }, { status: 400 });
  return NextResponse.json({ ok: true });
}
