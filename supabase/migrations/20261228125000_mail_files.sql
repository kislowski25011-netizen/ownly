-- An invoice or credit note that came as a PDF with an order mail. It waits with the entry and moves to the person's own
-- documents when they accept it. When they remove the entry, it is gone.
alter table public.mail_finds
  add column file bytea check (octet_length(file) between 1 and 400000),
  -- So a list can say that there is a file without loading it.
  add column file_bytes integer generated always as (octet_length(file)) stored;

-- One more parameter makes another function, so the old one goes. Calls without a file work as before.
drop function public.receive_mail(text, text, text, jsonb, text);
create function public.receive_mail(
  p_code text, p_kind text, p_sender text, p_details jsonb, p_fingerprint text, p_file text default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid; v_hits int; v_hour timestamptz := date_trunc('hour', now()); v_number text; v_file bytea;
begin
  select user_id into v_uid from public.mail_addresses where code = p_code for update;
  if not found then return 'unknown'; end if;

  insert into private.rate_limits as r (subject, bucket, window_start) values (v_uid::text, 'mail_in', v_hour)
  on conflict (subject, bucket, window_start) do update set hits = r.hits + 1 returning hits into v_hits;
  if v_hits = 1 then
    delete from private.rate_limits where subject = v_uid::text and window_start < now() - interval '1 day';
  end if;
  if v_hits > 60 then return 'limit'; end if;
  update public.mail_addresses set last_mail_at = now() where user_id = v_uid;
  if p_kind is null then return 'dropped'; end if;

  -- The facts count without the file. So a file that is too large, no PDF or one too many is left out, not the entry.
  if char_length(p_file) between 1 and 540000 then
    begin
      v_file := decode(p_file, 'base64');
    exception when invalid_parameter_value then v_file := null;
    end;
    if octet_length(v_file) > 400000 or substring(v_file from 1 for 5) is distinct from '\x255044462d'::bytea
      or (select coalesce(sum(file_bytes), 0) from public.mail_finds where user_id = v_uid) + octet_length(v_file) > 5000000
    then v_file := null; end if;
  end if;

  -- The order is there already, typed in or taken over earlier. A file with it is still worth having.
  v_number := nullif(btrim(p_details ->> 'orderNumber'), '');
  if p_kind = 'order' and v_file is null and v_number is not null and exists (
    select 1 from public.orders where user_id = v_uid and not is_sample and lower(order_number) = lower(v_number)) then
    return 'known';
  end if;
  if (select count(*) from public.mail_finds where user_id = v_uid) >= 100 then return 'full'; end if;
  insert into public.mail_finds (user_id, kind, sender, details, fingerprint, file)
  values (v_uid, p_kind, p_sender, p_details, p_fingerprint, v_file)
  on conflict (user_id, fingerprint) do nothing;
  return case when found then 'stored' else 'known' end;
end $$;
revoke execute on function public.receive_mail(text, text, text, jsonb, text, text) from public;
grant execute on function public.receive_mail(text, text, text, jsonb, text, text) to anon;
