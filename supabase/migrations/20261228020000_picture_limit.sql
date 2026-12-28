-- The app may load a product's picture from the shop's page when a person gives the link. Thirty an hour are plenty for
-- a person and too few to use our server for something else. The rest of the function is unchanged.
create or replace function public.consume_rate_limit(p_bucket text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_max int; v_secs int; v_start timestamptz; v_hits int;
begin
  if v_uid is null then return false; end if;
  case p_bucket
    when 'assistant' then v_max := 40; v_secs := 3600;
    when 'extraction' then v_max := 20; v_secs := 3600;
    when 'tracking' then v_max := 60; v_secs := 3600;
    when 'upload' then v_max := 60; v_secs := 3600;
    when 'export' then v_max := 10; v_secs := 3600;
    when 'picture' then v_max := 30; v_secs := 3600;
    else return false;
  end case;
  v_start := to_timestamp(floor(extract(epoch from now()) / v_secs) * v_secs);
  insert into private.rate_limits as rl (subject, bucket, window_start) values (v_uid::text, p_bucket, v_start)
  on conflict (subject, bucket, window_start) do update set hits = rl.hits + 1 returning hits into v_hits;
  if v_hits = 1 then
    delete from private.rate_limits where subject = v_uid::text and window_start < now() - interval '1 day';
  end if;
  return v_hits <= v_max;
end $$;
