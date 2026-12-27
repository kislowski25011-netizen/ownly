-- Daily limits for AI that nobody can reset, an account that cannot go while its files are still there,
-- and error reports that new errors can always get into.

-- ---------------------------------------------------------------- AI per day
-- Counts one AI call and answers 'ok', 'person' or 'service'. The limits come from the server's settings. A person can call
-- this directly too, but only ever use up their own share: 50 a day is the ceiling here, whatever the caller asks for.
create function public.take_ai_call(p_per_person int, p_total int) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_day timestamptz := date_trunc('day', now() at time zone 'Europe/Berlin') at time zone 'Europe/Berlin';
  v_person int := least(coalesce(p_per_person, 0), 50);
begin
  if v_uid is null or v_person < 1 then return 'person'; end if;
  if coalesce(p_total, 0) < 1 then return 'service'; end if;

  insert into private.rate_limits as r (subject, bucket, window_start) values (v_uid::text, 'ai_day', v_day)
  on conflict (subject, bucket, window_start) do update set hits = r.hits + 1 where r.hits < v_person;
  if not found then return 'person'; end if;

  insert into private.rate_limits as r (subject, bucket, window_start) values ('service', 'ai_day', v_day)
  on conflict (subject, bucket, window_start) do update set hits = r.hits + 1 where r.hits < p_total;
  if not found then
    -- Nothing was used, so the person's own share stays as it was.
    update private.rate_limits set hits = hits - 1 where subject = v_uid::text and bucket = 'ai_day' and window_start = v_day;
    return 'service';
  end if;
  delete from private.rate_limits where subject = 'service' and window_start < now() - interval '2 days';
  return 'ok';
end $$;
revoke execute on function public.take_ai_call(int, int) from public, anon;
grant execute on function public.take_ai_call(int, int) to authenticated;

-- ---------------------------------------------------------------- deleting an account
-- Names of a person's own files, also those that no document mentions, for example after an upload that broke off.
create function public.my_file_paths(p_limit int default 100) returns setof text
language sql stable security invoker set search_path = '' as $$
  select name from storage.objects
  where bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text
  order by name limit least(greatest(p_limit, 1), 1000)
$$;
revoke execute on function public.my_file_paths(int) from public, anon;
grant execute on function public.my_file_paths(int) to authenticated;

-- Files can only be removed by their owner. An account that is gone could never do it, so files go first or nothing does.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if exists (select 1 from storage.objects where bucket_id = 'documents' and (storage.foldername(name))[1] = v_uid::text) then
    raise exception 'your files have to be removed first' using errcode = 'P0001';
  end if;
  delete from private.rate_limits where subject = v_uid::text;
  delete from auth.users where id = v_uid;
end $$;

-- A session stays valid for a while after its account is gone. It must not store new files.
create or replace function private.storage_room() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users where id = (select auth.uid()))
    and count(*) < 500 and coalesce(sum((metadata ->> 'size')::bigint), 0) < 100 * 1024 * 1024
  from storage.objects where bucket_id = 'documents' and owner_id = (select auth.uid())::text
$$;

-- ---------------------------------------------------------------- error reports
-- Anyone can write here. When the table is full the longest unseen entry makes room, so nobody can shut out new errors.
create or replace function public.report_error(p_side text, p_name text, p_place text, p_frames text[], p_release text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_frames text; v_key text;
begin
  if p_side not in ('browser', 'server')
    or p_name !~ '^[A-Za-z]{1,60}$'
    or p_place !~ '^/[A-Za-z0-9_./()\[\]-]{0,159}$'
    or p_release !~ '^[A-Za-z0-9._-]{1,40}$' then return;
  end if;
  select coalesce(string_agg(f, E'\n' order by n), '') into v_frames
  from unnest(p_frames[1:8]) with ordinality as u (f, n)
  where f ~ '^[A-Za-z0-9_./()\[\]@~%+-]{1,200}:[0-9]{1,7}:[0-9]{1,7}$';

  delete from private.error_reports where last_seen < now() - interval '90 days';
  v_key := md5(concat_ws('|', p_side, p_name, p_place, v_frames, p_release));
  update private.error_reports set hits = least(hits + 1, 1000000), last_seen = now() where fingerprint = v_key;
  if found then return; end if;

  delete from private.error_reports where fingerprint in (
    select fingerprint from private.error_reports order by last_seen desc, fingerprint offset 499);
  insert into private.error_reports (fingerprint, side, name, place, frames, release)
  values (v_key, p_side, p_name, p_place, v_frames, p_release)
  on conflict (fingerprint) do update set hits = private.error_reports.hits + 1, last_seen = now();
end $$;
