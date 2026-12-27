-- Errors that visitors ran into, grouped, without anything about the person or their purchases.
-- The table is in "private", so no key reaches it through the API. Read it in the database dashboard.
create table private.error_reports (
  fingerprint text primary key,
  side text not null check (side in ('browser', 'server')),
  name text not null,
  place text not null,
  frames text not null,
  release text not null,
  hits integer not null default 1,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
alter table private.error_reports enable row level security;
revoke all on private.error_reports from public, anon, authenticated, service_role;

-- Anyone can call this, so it trusts nothing: every field must look like code, not like text,
-- and the table stops growing at 500 different errors.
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

  v_key := md5(concat_ws('|', p_side, p_name, p_place, v_frames, p_release));
  update private.error_reports set hits = least(hits + 1, 1000000), last_seen = now() where fingerprint = v_key;
  if found then return; end if;

  delete from private.error_reports where last_seen < now() - interval '90 days';
  if (select count(*) from private.error_reports) >= 500 then return; end if;
  insert into private.error_reports (fingerprint, side, name, place, frames, release)
  values (v_key, p_side, p_name, p_place, v_frames, p_release)
  on conflict (fingerprint) do update set hits = private.error_reports.hits + 1, last_seen = now();
end $$;
revoke execute on function public.report_error(text, text, text, text[], text) from public;
grant execute on function public.report_error(text, text, text, text[], text) to anon, authenticated;
