// POST /api/admin/clips เพิ่มคลิป (Admin, Teacher) ยังไม่ผูกกับหัวข้อจนกว่าจะบันทึกหัวข้อ
//   { template: true, title }                      เริ่มจากคลิป ICIT ที่มากับเว็บ
//   { id, title, version, scenes, seconds }        ไฟล์ที่เบราว์เซอร์อัปโหลดไว้ก่อนแล้ว (version = null: มีแค่ต้นฉบับ)
import { NextResponse } from "next/server";
import { z } from "zod";
import { CLIP_COLUMNS, type ClipRow, sourcePath, VERSION_RE, versionPaths } from "@/lib/clips";
import { filesExist, staffApi } from "@/lib/clips-admin";

const title = z.string().trim().min(1).max(120);
const schema = z.union([
  z.object({ template: z.literal(true), title }),
  z.object({ id: z.string().uuid(), title, version: z.string().regex(VERSION_RE).nullable(), scenes: z.number().int().min(1).max(999), seconds: z.number().int().min(0).max(7200) }),
]);

export async function POST(request: Request) {
  const auth = await staffApi("media.edit");
  if (auth.denied) return auth.denied;
  const { tr, db } = auth;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: tr("ข้อมูลไม่ถูกต้อง") }, { status: 400 });
  const v = parsed.data;

  let row: Record<string, unknown>;
  if ("template" in v) {
    // คลิป ICIT ตัวแรกยังว่างอยู่: ใช้ตัวนั้น งานที่เคยแก้ค้างไว้ในเบราว์เซอร์จะได้ไม่หาย
    const { data: first } = await db.from("clips").select(CLIP_COLUMNS).eq("builtin", true).not("unused_at", "is", null).maybeSingle<ClipRow>();
    if (first) return NextResponse.json({ ok: true, clip: first });
    row = { title: v.title, scenes: 34, duration_sec: 270 };
  } else {
    const paths = v.version ? versionPaths(v.id, v.version) : null;
    if (!(await filesExist(db, [sourcePath(v.id), ...Object.values(paths ?? {})])))
      return NextResponse.json({ error: tr("อัปโหลดไฟล์ไม่ครบ ลองเลือกไฟล์อีกครั้ง") }, { status: 400 });
    row = { id: v.id, title: v.title, source_path: sourcePath(v.id), ...paths, scenes: v.scenes, duration_sec: v.seconds };
  }
  const { data, error } = await db.from("clips").insert(row).select(CLIP_COLUMNS).single<ClipRow>();
  if (error) return NextResponse.json({ error: tr("เพิ่มคลิปไม่สำเร็จ ลองอีกครั้ง") }, { status: 400 });
  return NextResponse.json({ ok: true, clip: data }, { status: 201 });
}
