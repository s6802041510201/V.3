-- =====================================================================
-- รอบรู้ มจพ. — patch: clips (รวมคลิปที่แก้ได้เข้ากับหัวข้อในคลังสื่อ)
--
-- วิธีใช้: Supabase Dashboard -> SQL Editor -> New query -> วางทั้งไฟล์ -> Run
--          รันซ้ำได้ ไม่ทำให้ข้อมูลเดิมหาย (ถ้าเคยรันไฟล์นี้รุ่นก่อนมาแล้ว ไฟล์นี้ปรับให้เอง)
--
-- หลักการ: 1 หัวข้อ (ตาราง media) มีคลิปที่แก้ได้ได้ 1 คลิป (ตาราง clips)
--          การเผยแพร่ดูจากหัวข้อที่เดียว คลิปไม่มีสถานะของตัวเอง
-- ไฟล์อยู่ในบัคเก็ต clips (ไม่สาธารณะ บีบอัดแล้ว ประมาณ 8 MB ต่อไฟล์)
--   source/    ต้นฉบับที่อัปโหลด (คลิปที่เริ่มจากคลิป ICIT ไม่มีไฟล์นี้)
--   project/   งานแก้ ณ ตอนกดบันทึกคลิป (ใช้เปิดแก้ต่อที่เครื่องอื่น)
--   published/ ฉบับที่นักศึกษาดู
-- สิทธิ์: Admin ทำได้ทั้งหมด · Teacher แก้ได้เฉพาะคลิปของหัวข้อที่เป็นฉบับร่าง
--         · คนทั่วไปอ่านได้เฉพาะคลิปของหัวข้อที่กำลังเผยแพร่
-- =====================================================================

-- 0) ถอดของรุ่นก่อนออกก่อน (มีเฉพาะเครื่องที่เคยรันไฟล์นี้) ------------------------
drop policy if exists clips_bucket_public_read on storage.objects;
drop policy if exists clips_bucket_admin_all   on storage.objects;
drop policy if exists clips_bucket_staff_read   on storage.objects;
drop policy if exists clips_bucket_staff_insert on storage.objects;
drop policy if exists clips_bucket_delete       on storage.objects;

-- 1) ตารางคลิป ------------------------------------------------------------
create table if not exists public.clips (
  id             uuid primary key default gen_random_uuid(),
  title          text not null check (char_length(btrim(title)) between 1 and 120),
  builtin        boolean not null default false,
  source_path    text check (source_path ~ '^source/[0-9a-f-]{36}\.html\.gz$'),
  project_path   text check (project_path ~ '^project/[0-9a-f-]{36}/[a-z0-9]{6,20}\.json\.gz$'),
  published_path text check (published_path ~ '^published/[0-9a-f-]{36}/[a-z0-9]{6,20}\.html\.gz$'),
  scenes         integer not null default 0 check (scenes between 0 and 999),
  duration_sec   integer not null default 0 check (duration_sec between 0 and 7200),
  created_by     uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

drop policy if exists clips_public_read on public.clips;
drop policy if exists clips_admin_all   on public.clips;
drop policy if exists clips_staff_read   on public.clips;
drop policy if exists clips_staff_insert on public.clips;
drop policy if exists clips_staff_update on public.clips;
drop policy if exists clips_admin_delete on public.clips;
drop trigger if exists clips_before_write on public.clips;

alter table public.clips add column if not exists saved_at   timestamptz;
alter table public.clips add column if not exists updated_by uuid references public.profiles (id) on delete set null;
alter table public.clips add column if not exists unused_at  timestamptz default now();
-- คอลัมน์ของรุ่นก่อนที่เลิกใช้ (สถานะเผยแพร่และถังขยะไปใช้ของหัวข้อแทน)
alter table public.clips
  drop column if exists status,
  drop column if exists cover_path,
  drop column if exists published_at,
  drop column if exists deleted_at,
  drop column if exists hidden;
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'clips' and column_name = 'slug') then
    delete from public.clips where slug = 'icit2d';     -- คลิปตัวอย่าง 2D ไม่มีไฟล์ และเผยแพร่ไม่ได้
    alter table public.clips drop column slug;
  end if;
  alter table public.clips drop constraint if exists clips_check;    -- กฎเดิม: ต้องมีไฟล์ต้นฉบับเสมอ
end;
$$;
create unique index if not exists clips_one_builtin_uq on public.clips (builtin) where builtin;

comment on table  public.clips            is 'คลิปที่แก้ได้จากช่องกรอก ผูกกับหัวข้อผ่าน media.clip_id';
comment on column public.clips.builtin    is 'true = คลิป ICIT 3D ตัวแรกที่มากับเว็บ (public/clip3d/icit.html)';
comment on column public.clips.source_path is 'ไฟล์ที่อัปโหลด ว่าง = เริ่มจากคลิป ICIT ที่มากับเว็บ';
comment on column public.clips.unused_at  is 'มีค่า = ไม่ได้อยู่ในหัวข้อไหน ครบ 30 วันเว็บลบถาวรให้เอง';

-- 2) ผูกคลิปกับหัวข้อ -------------------------------------------------------
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'media' and column_name = 'clip_id') then
    alter table public.media add column clip_id uuid references public.clips (id) on delete restrict;
    -- ถังขยะเริ่มลบเองเมื่อครบ 30 วันตั้งแต่รุ่นนี้ ของที่อยู่ในถังก่อนแล้วจึงเริ่มนับใหม่วันนี้
    update public.media set deleted_at = now() where deleted_at is not null;
  end if;
end;
$$;
create unique index if not exists media_clip_id_uq on public.media (clip_id) where clip_id is not null;
comment on column public.media.clip_id is 'คลิปที่แก้ได้ของหัวข้อนี้ ถ้าบันทึกคลิปแล้ว นักศึกษาเห็นคลิปนี้แทน MP4';

-- เผยแพร่ได้เมื่อมีวิดีโอหรือคลิป
alter table public.media drop constraint if exists media_not_draft_needs_video_ck;
alter table public.media add constraint media_not_draft_needs_video_ck
  check (status = 'draft' or video_169_path is not null or video_916_path is not null or clip_id is not null);

-- view นี้จำรายการคอลัมน์ตอนสร้าง จึงต้องสร้างใหม่ (เนื้อหาเดียวกับใน schema.sql)
drop view if exists public.media_with_state;
create view public.media_with_state with (security_invoker = true) as
select
  m.*,
  case
    when m.deleted_at is not null                               then 'deleted'
    when m.status = 'draft'                                     then 'draft'
    when m.publish_at > now()                                   then 'scheduled'
    when m.unpublish_at is not null and m.unpublish_at <= now() then 'expired'
    else 'live'
  end as live_state
from public.media m;
comment on view public.media_with_state is 'สื่อ + live_state (deleted/draft/scheduled/expired/live) ไว้แสดงในตารางคลังสื่อ';
grant select on public.media_with_state to anon, authenticated;

-- 3) กฎตอนบันทึกคลิป --------------------------------------------------------
create or replace function public.clips_before_write()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  -- pg_trigger_depth() > 1 = มาจาก trigger ของตาราง media ด้านล่าง ไม่ใช่คนกดเอง
  if tg_op = 'UPDATE' and pg_trigger_depth() = 1 then
    if public.current_role_name() = 'editor'
       and not exists (select 1 from public.media m where m.clip_id = old.id and m.status = 'draft' and m.deleted_at is null) then
      raise exception 'บทบาท Editor แก้ไขได้เฉพาะสื่อที่เป็นฉบับร่าง' using errcode = '42501';
    end if;
    new.unused_at := old.unused_at;
  end if;
  if tg_op = 'INSERT' then
    if auth.uid() is not null then new.builtin := false; end if;
    new.created_by := auth.uid();
    new.updated_by := auth.uid();
    new.unused_at  := now();
  else
    new.id          := old.id;
    new.builtin     := old.builtin;
    new.source_path := old.source_path;
    new.created_at  := old.created_at;
    -- ยอมให้เป็นค่าว่างได้ เพราะเกิดขึ้นเองตอนลบบัญชีคนที่เพิ่มคลิป
    if new.created_by is not null then new.created_by := old.created_by; end if;
  end if;
  -- เวลาและชื่อคนที่บันทึก ใช้เตือนเมื่อมีคนอื่นบันทึกไปก่อน
  if tg_op = 'INSERT' or new.published_path is distinct from old.published_path then
    new.updated_by := coalesce(auth.uid(), new.updated_by);
    new.saved_at   := case when new.published_path is null then null else now() end;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger clips_before_write
  before insert or update on public.clips
  for each row execute function public.clips_before_write();

drop trigger if exists clips_audit on public.clips;
create trigger clips_audit
  after insert or update or delete on public.clips
  for each row execute function public.log_audit();

-- จำว่าคลิปไหนไม่ได้อยู่ในหัวข้อแล้ว
create or replace function public.media_clip_link()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op <> 'INSERT' and old.clip_id is not null and (tg_op = 'DELETE' or new.clip_id is distinct from old.clip_id) then
    update public.clips set unused_at = now() where id = old.clip_id;
  end if;
  if tg_op <> 'DELETE' and new.clip_id is not null and (tg_op = 'INSERT' or new.clip_id is distinct from old.clip_id) then
    update public.clips set unused_at = null where id = new.clip_id;
  end if;
  return null;
end;
$$;
drop trigger if exists media_clip_link on public.media;
create trigger media_clip_link
  after insert or delete or update of clip_id on public.media
  for each row execute function public.media_clip_link();

-- ชื่อคนที่บันทึกล่าสุด (Teacher อ่านตาราง profiles ของคนอื่นไม่ได้ จึงให้ดูได้เฉพาะชื่อผ่านฟังก์ชันนี้)
create or replace function public.staff_name(p_id uuid)
returns text
language sql stable security definer set search_path = ''
as $$ select case when public.is_staff() then (select p.name from public.profiles p where p.id = p_id) end $$;
revoke all on function public.staff_name(uuid) from public, anon;
grant execute on function public.staff_name(uuid) to authenticated;

-- 4) สิทธิ์ของตาราง ----------------------------------------------------------
alter table public.clips enable row level security;
-- คนทั่วไปเห็นเฉพาะคอลัมน์ที่ใช้เปิดคลิป และเฉพาะคลิปของหัวข้อที่กำลังเผยแพร่ (RLS ของ media กรองให้)
revoke all on public.clips from anon;
grant select (id, published_path, scenes, duration_sec) on public.clips to anon;
grant select, insert, update, delete on public.clips to authenticated;

create policy clips_public_read on public.clips for select to anon
  using (exists (select 1 from public.media m where m.clip_id = clips.id));
create policy clips_staff_read on public.clips for select to authenticated
  using ((select public.is_staff()));
create policy clips_staff_insert on public.clips for insert to authenticated
  with check ((select public.is_staff()));
create policy clips_staff_update on public.clips for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));
create policy clips_admin_delete on public.clips for delete to authenticated
  using ((select public.is_admin()));      -- คลิปที่ยังอยู่ในหัวข้อลบไม่ได้ (media.clip_id เป็น restrict)

-- ลบหัวข้อถาวร: Admin และต้องอยู่ในถังขยะก่อน
drop policy if exists media_admin_delete on public.media;
create policy media_admin_delete on public.media for delete to authenticated
  using ((select public.is_admin()) and deleted_at is not null);

-- 5) บัคเก็ตเก็บไฟล์ (ไม่สาธารณะ ไฟล์ละไม่เกิน 20 MB) --------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('clips', 'clips', false, 20971520, array['application/gzip'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy clips_bucket_public_read on storage.objects for select to anon
  using (bucket_id = 'clips' and exists (select 1 from public.clips c where c.published_path = storage.objects.name));
create policy clips_bucket_staff_read on storage.objects for select to authenticated
  using (bucket_id = 'clips' and (select public.is_staff()));
create policy clips_bucket_staff_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'clips' and (select public.is_staff()));
-- ทีมงานลบได้เฉพาะไฟล์ที่ไม่มีคลิปไหนใช้แล้ว (ฉบับเก่าหลังบันทึกใหม่) เพื่อคืนพื้นที่ 1 GB
create policy clips_bucket_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'clips' and (select public.is_staff())
    and not exists (
      select 1 from public.clips c
      where storage.objects.name in (c.source_path, c.project_path, c.published_path)
    )
  );

-- ภาพปกที่ระบบทำจากคลิป (อยู่ในบัคเก็ต media) ทีมงานลบได้เมื่อไม่มีหัวข้อไหนใช้แล้ว
drop policy if exists media_bucket_clip_cover_delete on storage.objects;
create policy media_bucket_clip_cover_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'media' and storage.objects.name like 'covers/clip\_%' and (select public.is_staff())
    and not exists (select 1 from public.media m where m.cover_path = storage.objects.name)
  );

-- 6) คลิป ICIT 3D ที่มากับเว็บ: ใส่ให้หัวข้อที่ใช้ slug "icit" ----------------------------
--    หัวข้อที่เผยแพร่อยู่ยังแสดงวิดีโอเดิม จนกว่าจะกด "บันทึกคลิป" ครั้งแรก
insert into public.clips (title, builtin, scenes, duration_sec)
select 'ใช้งานระบบ ICIT ฉบับเต็ม (3D)', true, 34, 270
where not exists (select 1 from public.clips where builtin);

update public.media m set clip_id = c.id
from public.clips c
where c.builtin and c.unused_at is not null
  and m.slug = 'icit' and m.deleted_at is null and m.clip_id is null;

-- ให้ API ของ Supabase รู้จักของใหม่ทันที
notify pgrst, 'reload schema';

-- ตรวจผล: ต้องเห็นคลิป ICIT 1 แถว (ช่องหัวข้อว่างได้ ถ้าไม่มีหัวข้อที่ใช้ slug icit)
select c.title as "คลิป", m.title as "อยู่ในหัวข้อ"
from public.clips c left join public.media m on m.clip_id = c.id
order by c.created_at;
