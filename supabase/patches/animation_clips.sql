-- =====================================================================
-- FRESHY QUEST — patch: animation_clips (คลังคลิปแอนิเมชันที่ Admin อัปโหลดเข้า /admin/animation)
--
-- วิธีใช้: Supabase Dashboard -> SQL Editor -> New query -> วางทั้งไฟล์ -> Run
--          ต้องรัน supabase/patches/animation_drafts.sql มาก่อนแล้ว (ไฟล์นี้ต่อยอดจากตารางนั้น)
--          รันซ้ำได้ ไม่ทำให้ข้อมูลเดิมหาย
--
-- เก็บอะไร:
--   * ตาราง animation_clips  = รายการคลิป (ชื่อ, slug, ที่เก็บไฟล์ .html, ขนาด, จำนวนช็อต, ความยาว)
--   * บัคเก็ต animation-clips = ตัวไฟล์ .html ของแต่ละคลิป (ส่วนตัว ไม่เปิดสาธารณะ)
--   * โค้ดช็อตที่แก้ เก็บในตาราง animation_drafts เดิม โดยใช้ slug ของคลิปเป็น key
--   * คลิปตัวอย่าง "ICIT EP.01" อยู่ในโค้ดเว็บอยู่แล้ว (public/animation/ep01.html) จึงไม่ต้องมีแถวในตารางนี้
-- ใครใช้ได้: Admin เท่านั้น
-- =====================================================================

-- 1) ตารางรายการคลิป -----------------------------------------------------
create table if not exists public.animation_clips (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique
              check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 60 and slug <> 'icit-ep01'),
  title       text not null check (char_length(btrim(title)) between 1 and 120),
  html_path   text not null check (html_path ~ '^clips/[A-Za-z0-9._-]+\.html$'),
  file_size   integer not null check (file_size > 0 and file_size <= 15728640),   -- 15 MB
  shot_count  integer check (shot_count is null or shot_count between 0 and 999),
  duration_sec integer check (duration_sec is null or duration_sec between 0 and 7200),
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.animation_clips is 'รายการคลิปแอนิเมชัน (ไฟล์ .html อยู่ในบัคเก็ต animation-clips) จัดการได้เฉพาะ Admin';

create or replace function public.animation_clips_before_write()
returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    new.created_at := now();
  else
    -- ห้ามเปลี่ยน slug/ผู้สร้าง/เวลาสร้างหลังสร้างแล้ว (slug ผูกกับโค้ดที่แก้ในตาราง animation_drafts)
    new.slug       := old.slug;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists animation_clips_before_write on public.animation_clips;
create trigger animation_clips_before_write
  before insert or update on public.animation_clips
  for each row execute function public.animation_clips_before_write();

drop trigger if exists animation_clips_audit on public.animation_clips;
create trigger animation_clips_audit
  after insert or update or delete on public.animation_clips
  for each row execute function public.log_audit();

alter table public.animation_clips enable row level security;

drop policy if exists animation_clips_admin_read   on public.animation_clips;
drop policy if exists animation_clips_admin_insert on public.animation_clips;
drop policy if exists animation_clips_admin_update on public.animation_clips;
drop policy if exists animation_clips_admin_delete on public.animation_clips;
create policy animation_clips_admin_read on public.animation_clips for select to authenticated
  using ((select public.is_admin()));
create policy animation_clips_admin_insert on public.animation_clips for insert to authenticated
  with check ((select public.is_admin()));
create policy animation_clips_admin_update on public.animation_clips for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
create policy animation_clips_admin_delete on public.animation_clips for delete to authenticated
  using ((select public.is_admin()));

-- 2) ให้ Admin ลบโค้ดที่แก้ของคลิปได้ (ใช้ตอนลบคลิป) ---------------------------
drop policy if exists animation_drafts_admin_delete on public.animation_drafts;
create policy animation_drafts_admin_delete on public.animation_drafts for delete to authenticated
  using ((select public.is_admin()));

-- 3) บัคเก็ตเก็บไฟล์ .html ของคลิป (ส่วนตัว: ต้องล็อกอินเป็น Admin ถึงจะอ่านได้) ----
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'animation-clips', 'animation-clips',
  false,                                  -- ไม่เปิดสาธารณะ นักศึกษาและคนทั่วไปเปิดไฟล์นี้ไม่ได้
  15728640,                               -- 15 MB ต่อไฟล์
  array['text/html']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists animation_clips_bucket_admin_insert on storage.objects;
drop policy if exists animation_clips_bucket_admin_read   on storage.objects;
drop policy if exists animation_clips_bucket_admin_update on storage.objects;
drop policy if exists animation_clips_bucket_admin_delete on storage.objects;
create policy animation_clips_bucket_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'animation-clips' and (select public.is_admin()));
create policy animation_clips_bucket_admin_read on storage.objects for select to authenticated
  using (bucket_id = 'animation-clips' and (select public.is_admin()));
create policy animation_clips_bucket_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'animation-clips' and (select public.is_admin()))
  with check (bucket_id = 'animation-clips' and (select public.is_admin()));
create policy animation_clips_bucket_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'animation-clips' and (select public.is_admin()));

-- ให้ API ของ Supabase รู้จักตารางใหม่ทันที (ถ้าไม่ทำ บางครั้งหน้าเว็บจะยังบอกว่า "ไม่มีตาราง" ทั้งที่สร้างแล้ว)
notify pgrst, 'reload schema';

-- ตรวจผล:
--   select policyname, cmd from pg_policies where tablename = 'animation_clips' order by cmd;   -- ควรได้ 4 แถว
--   select id, public, file_size_limit from storage.buckets where id = 'animation-clips';        -- public = false

-- =====================================================================
-- ยกเลิกทั้งหมด (ถ้าไม่ต้องการ): ลบไฟล์ในบัคเก็ตผ่านหน้า Storage ใน Dashboard ก่อน แล้วรัน
--   drop table if exists public.animation_clips;
--   drop function if exists public.animation_clips_before_write();
--   drop policy if exists animation_drafts_admin_delete on public.animation_drafts;
--   drop policy if exists animation_clips_bucket_admin_insert on storage.objects;
--   drop policy if exists animation_clips_bucket_admin_read   on storage.objects;
--   drop policy if exists animation_clips_bucket_admin_update on storage.objects;
--   drop policy if exists animation_clips_bucket_admin_delete on storage.objects;
--   delete from storage.buckets where id = 'animation-clips';  -- (ถ้าบัคเก็ตว่างแล้ว)
-- =====================================================================
