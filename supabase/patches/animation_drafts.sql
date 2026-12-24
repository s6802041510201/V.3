-- =====================================================================
-- FRESHY QUEST — patch: animation_drafts (เก็บโค้ดช็อตที่ Admin แก้ในหน้า /admin/animation)
--
-- วิธีใช้: Supabase Dashboard -> SQL Editor -> New query -> วางทั้งไฟล์ -> Run
--          รันได้หลัง schema.sql (ใช้ฟังก์ชัน is_admin(), log_audit() ที่ schema.sql สร้างไว้)
--          รันซ้ำได้ ไม่ทำให้ข้อมูลเดิมหาย
--
-- เก็บอะไร: เฉพาะช็อตที่ "ต่างจากต้นฉบับ" ในรูป JSON เช่น {"3": "shot(3, {...})", "0": "config({...})"}
--          ต้นฉบับอยู่ในไฟล์ public/animation/ep01.html ไม่ต้องเก็บซ้ำ
-- ใครใช้ได้: Admin เท่านั้น (ตรงกับสิทธิ์ animation.manage ใน src/lib/permissions.ts)
-- ประวัติ: trigger log_audit บันทึกลง audit_logs ทุกครั้ง จึงย้อนดูโค้ดเวอร์ชันเก่าได้
-- =====================================================================

create table if not exists public.animation_drafts (
  id         uuid primary key default gen_random_uuid(),
  key        text not null unique check (key ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(key) <= 60),
  code       jsonb not null default '{}'::jsonb
             check (jsonb_typeof(code) = 'object' and pg_column_size(code) <= 400000),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
comment on table public.animation_drafts is 'โค้ดช็อตของแอนิเมชันที่แก้แล้ว (เฉพาะส่วนที่ต่างจากไฟล์ต้นฉบับ) แก้ได้เฉพาะ Admin';

-- ตั้งผู้แก้และเวลาแก้เองที่ฐานข้อมูล ไม่เชื่อค่าจากฝั่งผู้ใช้
create or replace function public.animation_drafts_before_write()
returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists animation_drafts_before_write on public.animation_drafts;
create trigger animation_drafts_before_write
  before insert or update on public.animation_drafts
  for each row execute function public.animation_drafts_before_write();

drop trigger if exists animation_drafts_audit on public.animation_drafts;
create trigger animation_drafts_audit
  after insert or update or delete on public.animation_drafts
  for each row execute function public.log_audit();

alter table public.animation_drafts enable row level security;

drop policy if exists animation_drafts_admin_read   on public.animation_drafts;
drop policy if exists animation_drafts_admin_insert on public.animation_drafts;
drop policy if exists animation_drafts_admin_update on public.animation_drafts;
create policy animation_drafts_admin_read on public.animation_drafts for select to authenticated
  using ((select public.is_admin()));
create policy animation_drafts_admin_insert on public.animation_drafts for insert to authenticated
  with check ((select public.is_admin()));
create policy animation_drafts_admin_update on public.animation_drafts for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
-- ไม่มี policy ลบ: ลบแถวไม่ได้จากเว็บ (ถ้าจะล้างค่า ให้บันทึกเป็น {} แทน)

-- ตรวจผล: ควรได้ 3 แถว (select / insert / update)
-- select policyname, cmd from pg_policies where tablename = 'animation_drafts' order by cmd;

-- =====================================================================
-- ยกเลิกทั้งหมด (ถ้าไม่ต้องการ):
--   drop table if exists public.animation_drafts;
--   drop function if exists public.animation_drafts_before_write();
-- =====================================================================
