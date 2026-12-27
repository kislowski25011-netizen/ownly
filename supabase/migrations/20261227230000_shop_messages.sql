-- Messages the app sends to a shop because the person pressed "Send email". The text itself is not stored: the person gets a
-- copy in their own mailbox. Kept is only what they need to know later: about what, to which address and when.

-- ---------------------------------------------------------------- where shops want to be written to
-- Read on the shops' own pages, with the address of the page and the day. Shops that only offer a form stay empty.
alter table public.retailers
  add column contact_email text check (contact_email ~ '^[^@[:space:]<>",;]+@[^@[:space:]<>",;]+\.[a-z]{2,}$' and char_length(contact_email) <= 200),
  add column withdrawal_email text check (withdrawal_email ~ '^[^@[:space:]<>",;]+@[^@[:space:]<>",;]+\.[a-z]{2,}$' and char_length(withdrawal_email) <= 200),
  add column contact_url text check (contact_url ~ '^https://'),
  add column contact_checked_on date;

update public.retailers r set
  contact_email = v.contact, withdrawal_email = v.withdrawal, contact_url = v.url, contact_checked_on = '2026-12-27'
from (values
  ('Zalando', 'impressum@zalando.de', 'widerruf@zalando.de', 'https://www.zalando.de/zalando-terms'),
  ('OTTO', null, 'widerruf@info.otto.de', 'https://d.otto.de/files/20260901_OTTO_Market_AGB.pdf'),
  ('Thalia', 'info@thalia.de', 'info@thalia.de', 'https://www.thalia.de/hilfe/rechtliches/agb'),
  ('Lidl', 'info@lidl-shop.de', 'info@lidl-shop.de', 'https://www.lidl.de/c/impressum/s10005238'),
  ('Notebooksbilliger', 'service@notebooksbilliger.de', 'service@notebooksbilliger.de', 'https://www.notebooksbilliger.de/infocenter/section/conditions'),
  ('Alternate', 'reklamation@alternate.de', 'reklamation@alternate.de', 'https://www.alternate.de/HILFE/ALTERNATE/Widerrufsrecht'),
  ('Breuninger', 'kontakt@breuninger.de', 'kontakt@breuninger.de', 'https://www.breuninger.com/de/service/terms-of-service/'),
  ('Tchibo', 'service@tchibo.de', 'service@tchibo.de', 'https://www.tchibo.de/documents/allgemeine-geschaftsbedingungen-08-10-26.pdf'),
  ('Hornbach', 'onlineshop@hornbach.de', 'onlineshop@hornbach.de', 'https://media.hornbach.de/cms/de/hornbach-agb-im-onlinehandel.pdf'),
  ('toom', 'service@toom.de', 'service@toom.de', 'https://toom.de/fileadmin/contentseiten/AGBs/2026/2._Allgemeine_Geschaeftsbedigungen_fuer_den_toom_Online_Shop.pdf'),
  ('Apple', 'contactus.de@euro.apple.com', 'contactus.de@euro.apple.com', 'https://www.apple.com/de/shop/help/returns_refund'),
  ('About You', 'kundenservice@aboutyou.de', 'kundenservice@aboutyou.de', 'https://www.aboutyou.de/assets/documents/ABOUT_YOU_Terms_and_conditions_DE_de_Germany.pdf'),
  ('IKEA', 'impressum.de@ikea.com', 'widerruf.de@ikea.com', 'https://www.ikea.com/de/de/files/pdf/3f/0c/3f0ce5a0/2026-07_24_online-agb_clean.pdf'),
  ('Douglas', 'service@douglas.de', 'service@douglas.de', 'https://www.douglas.de/de/cp/bella-help-terms-and-conditions/bella-help-terms-and-conditions'),
  ('bonprix', 'service@bonprix.net', 'service@bonprix.net', 'https://www.bonprix.de/service/agb/'),
  ('C&A', 'service@shop-cunda.de', 'service@shop-cunda.de', 'https://www.c-and-a.com/shop-img/pdf/de/AGBs/CA_TC_Germany_21072026.pdf'),
  ('Home24', 'service@home24.de', 'service@home24.de', 'https://www.home24.de/home24-agb/'),
  ('Galaxus', null, 'widerruf@galaxus.de', 'https://www.galaxus.de/de/wiki/5641'),
  ('Deichmann', 'info@deichmann.com', 'info@deichmann.com', 'https://www.deichmann.com/de-de/agb')
) as v (name, contact, withdrawal, url)
where r.user_id is null and r.name = v.name;

-- ---------------------------------------------------------------- what was sent
create table public.shop_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  order_id uuid not null,
  return_id uuid,
  kind text not null check (kind in ('withdrawal', 'refund', 'reminder', 'missing', 'defect', 'short')),
  recipient text not null check (char_length(recipient) between 6 and 200),
  -- 'sending' that never ends means the run broke off: then nobody knows, and the app says so instead of guessing.
  status text not null default 'sending' check (status in ('sending', 'sent', 'failed')),
  created_at timestamptz not null default now(),
  foreign key (order_id, user_id) references public.orders (id, user_id) on delete cascade,
  foreign key (return_id, user_id) references public.returns (id, user_id) on delete set null (return_id)
);
create index shop_messages_order_idx on public.shop_messages (order_id, user_id, created_at desc);
create index shop_messages_return_idx on public.shop_messages (return_id, user_id) where return_id is not null;
create index shop_messages_user_idx on public.shop_messages (user_id, created_at desc);
alter table public.shop_messages enable row level security;
revoke all on public.shop_messages from anon, authenticated, service_role;
-- Read only: rows are written by the two functions below.
grant select on public.shop_messages to authenticated;
create policy "own rows: read" on public.shop_messages for select to authenticated using (user_id = (select auth.uid()));

-- Definer, because the limit lives in a table people cannot reach. Counts every attempt, also a failed one. Ten a day are more
-- than a person needs and too few for spam. 200 for everybody protect the sender's good name if many accounts are misused.
create function public.start_shop_message(p_order_id uuid, p_return_id uuid, p_kind text, p_recipient text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_day timestamptz := date_trunc('day', now() at time zone 'Europe/Berlin') at time zone 'Europe/Berlin';
  v_sample boolean; v_id uuid;
begin
  if v_uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  -- The lock lets a double click wait for the first one, which it then finds.
  select is_sample into v_sample from public.orders where id = p_order_id and user_id = v_uid for update;
  if not found then raise exception 'order not found' using errcode = 'P0002'; end if;
  if v_sample then raise exception 'this is sample data, so nothing is sent' using errcode = 'P0001'; end if;
  if p_return_id is not null and not exists (
    select 1 from public.returns where id = p_return_id and order_id = p_order_id and user_id = v_uid) then
    raise exception 'return not found' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.shop_messages where user_id = v_uid and order_id = p_order_id and kind = p_kind
      and return_id is not distinct from p_return_id and status <> 'failed' and created_at > now() - interval '5 minutes') then
    raise exception 'you sent this message a moment ago' using errcode = 'P0001';
  end if;

  insert into private.rate_limits as r (subject, bucket, window_start) values (v_uid::text, 'mail_day', v_day)
  on conflict (subject, bucket, window_start) do update set hits = r.hits + 1 where r.hits < 10;
  if not found then raise exception 'you can send ten messages a day' using errcode = 'P0001'; end if;
  insert into private.rate_limits as r (subject, bucket, window_start) values ('service', 'mail_day', v_day)
  on conflict (subject, bucket, window_start) do update set hits = r.hits + 1 where r.hits < 200;
  if not found then raise exception 'no more messages can be sent today' using errcode = 'P0001'; end if;

  insert into public.shop_messages (user_id, order_id, return_id, kind, recipient)
  values (v_uid, p_order_id, p_return_id, p_kind, p_recipient) returning id into v_id;
  return v_id;
end $$;

-- Definer, because people may only read the table. Only an open message of their own, and only once.
create function public.finish_shop_message(p_id uuid, p_sent boolean) returns void
language sql security definer set search_path = '' as $$
  update public.shop_messages set status = case when p_sent then 'sent' else 'failed' end
  where id = p_id and user_id = (select auth.uid()) and status = 'sending'
$$;
revoke execute on function public.start_shop_message(uuid, uuid, text, text), public.finish_shop_message(uuid, boolean) from public, anon;
grant execute on function public.start_shop_message(uuid, uuid, text, text), public.finish_shop_message(uuid, boolean) to authenticated;
