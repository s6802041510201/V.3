-- ใช้เมนูจัดการ Playlist ใน CMS: เปลี่ยน playlist หน้าแรกและบันทึกลำดับด่าน
-- รันไฟล์นี้ใน Supabase SQL Editor หลัง schema.sql

create or replace function public.set_home_playlist(p_playlist_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception using errcode = '42501', message = 'ต้องเป็น Admin เพื่อเปลี่ยน Playlist หน้าแรก';
  end if;

  update public.playlists
  set is_home = false
  where is_home and id <> p_playlist_id;

  update public.playlists
  set is_home = true
  where id = p_playlist_id;

  if not found then
    raise exception using errcode = 'P0002', message = 'ไม่พบ Playlist ที่เลือก';
  end if;
end;
$$;

create or replace function public.save_playlist_items(p_playlist_id uuid, p_media_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_requested_count integer;
  v_valid_count integer;
begin
  if not public.is_admin() then
    raise exception using errcode = '42501', message = 'ต้องเป็น Admin เพื่อจัดการลำดับด่าน';
  end if;

  if p_media_ids is null or cardinality(p_media_ids) > 100 then
    raise exception using errcode = '22023', message = 'รายการด่านไม่ถูกต้อง';
  end if;

  perform 1 from public.playlists where id = p_playlist_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'ไม่พบ Playlist ที่เลือก';
  end if;

  select count(distinct media_id), count(*)
  into v_valid_count, v_requested_count
  from unnest(p_media_ids) as requested(media_id);

  if v_valid_count <> v_requested_count then
    raise exception using errcode = '22023', message = 'มีด่านซ้ำใน Playlist';
  end if;

  select count(*)
  into v_valid_count
  from public.media
  where id = any(p_media_ids) and deleted_at is null;

  if v_valid_count <> v_requested_count then
    raise exception using errcode = '22023', message = 'มีด่านที่ไม่พบหรืออยู่ในถังขยะ';
  end if;

  delete from public.playlist_items where playlist_id = p_playlist_id;

  insert into public.playlist_items (playlist_id, media_id, sort_order)
  select p_playlist_id, requested.media_id, requested.position::integer
  from unnest(p_media_ids) with ordinality as requested(media_id, position);
end;
$$;

create or replace function public.delete_playlist(p_playlist_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception using errcode = '42501', message = 'ต้องเป็น Admin เพื่อลบ Playlist';
  end if;

  delete from public.playlists
  where id = p_playlist_id and not is_home;

  if not found then
    if exists (select 1 from public.playlists where id = p_playlist_id and is_home) then
      raise exception using errcode = '22023', message = 'เลือก Playlist หน้าแรกชุดอื่นก่อนลบชุดนี้';
    end if;
    raise exception using errcode = 'P0002', message = 'ไม่พบ Playlist ที่เลือก';
  end if;
end;
$$;

revoke all on function public.set_home_playlist(uuid) from public;
revoke all on function public.save_playlist_items(uuid, uuid[]) from public;
revoke all on function public.delete_playlist(uuid) from public;
grant execute on function public.set_home_playlist(uuid) to authenticated;
grant execute on function public.save_playlist_items(uuid, uuid[]) to authenticated;
grant execute on function public.delete_playlist(uuid) to authenticated;
