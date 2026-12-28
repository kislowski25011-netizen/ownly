-- Orders from emails. A person gets an own address and lets their mailbox pass on order mails to it. The app reads a mail
-- while it arrives and keeps only the few facts below. The mail, its subject and its text are never stored.

create table public.mail_addresses (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- The secret part of the address. Whoever knows it can write to it, so it is long, random and can be replaced.
  code text not null unique check (code ~ '^[0-9a-f]{24}$'),
  created_at timestamptz not null default now(),
  -- Also set by mails that were dropped, so the person can see that passing on works.
  last_mail_at timestamptz
);
alter table public.mail_addresses enable row level security;
revoke all on public.mail_addresses from anon, authenticated, service_role;
grant select on public.mail_addresses to authenticated;
create policy "own rows: read" on public.mail_addresses for select to authenticated using (user_id = (select auth.uid()));

-- What waits for the person. The row goes when they take it over or ignore it.
create table public.mail_finds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null
    check (kind in ('order', 'invoice', 'shipping', 'delivered', 'return', 'refund', 'cancelled', 'confirmation')),
  sender text check (char_length(sender) <= 200),
  -- Checked field by field in the app each time it is read, like any text from outside.
  details jsonb not null check (jsonb_typeof(details) = 'object' and pg_column_size(details) <= 16000),
  fingerprint text not null check (fingerprint ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  unique (user_id, fingerprint)
);
create index mail_finds_user_idx on public.mail_finds (user_id, created_at desc);
alter table public.mail_finds enable row level security;
revoke all on public.mail_finds from anon, authenticated, service_role;
grant select, delete on public.mail_finds to authenticated;
create policy "own rows: read" on public.mail_finds for select to authenticated using (user_id = (select auth.uid()));
create policy "own rows: delete" on public.mail_finds for delete to authenticated using (user_id = (select auth.uid()));

-- Definer, because nobody may choose their code themselves. A new address ends the old one at once.
create function public.set_mail_address(p_on boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_code text;
begin
  if v_uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if not p_on then
    delete from public.mail_addresses where user_id = v_uid;
    return null;
  end if;
  insert into public.mail_addresses as a (user_id, code) values (v_uid, encode(extensions.gen_random_bytes(12), 'hex'))
  on conflict (user_id) do update set code = excluded.code, created_at = now(), last_mail_at = null
  returning a.code into v_code;
  return v_code;
end $$;
revoke execute on function public.set_mail_address(boolean) from public, anon;
grant execute on function public.set_mail_address(boolean) to authenticated;

-- Definer, because a mail arrives without a signed-in person. The code in the address is what gives the right to add a row,
-- exactly like writing to that address does, so our server needs no key that skips the rules. It can only add: nothing is
-- read back but one word. p_kind is null for a mail that was dropped.
create function public.receive_mail(p_code text, p_kind text, p_sender text, p_details jsonb, p_fingerprint text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid; v_hits int; v_hour timestamptz := date_trunc('hour', now()); v_number text;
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

  -- The order is there already, typed in or taken over earlier.
  v_number := nullif(btrim(p_details ->> 'orderNumber'), '');
  if p_kind = 'order' and v_number is not null and exists (
    select 1 from public.orders where user_id = v_uid and not is_sample and lower(order_number) = lower(v_number)) then
    return 'known';
  end if;
  if (select count(*) from public.mail_finds where user_id = v_uid) >= 100 then return 'full'; end if;
  insert into public.mail_finds (user_id, kind, sender, details, fingerprint)
  values (v_uid, p_kind, p_sender, p_details, p_fingerprint)
  on conflict (user_id, fingerprint) do nothing;
  return case when found then 'stored' else 'known' end;
end $$;
revoke execute on function public.receive_mail(text, text, text, jsonb, text) from public;
grant execute on function public.receive_mail(text, text, text, jsonb, text) to anon;
