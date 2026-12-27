-- What a return really needs to know, money that arrives in parts or without a return, saving that can be repeated,
-- search by words, the shop catalogue for visitors, and limits so that one account cannot fill the service.

-- ---------------------------------------------------------------- new facts
alter table public.orders
  add column request_id uuid,                                    -- made once per form, so a repeated save stays one order
  add column ordered_on_known boolean not null default true,     -- false: ordered_on is the delivery date as a stand-in
  add column bought_from_business boolean,                       -- only asked where private people sell as well
  add column kept_on date;                                       -- the person decided to keep everything
create unique index orders_request_key on public.orders (user_id, request_id) where request_id is not null;

alter table public.returns
  add column declared_on date,                                   -- withdrawal declared to the shop
  add column received_on date,                                   -- the shop has the goods
  add column asked_on date;                                      -- last message to the shop about the money
alter table public.return_events add column happened_on date;
alter table public.refunds add column note text check (char_length(note) between 1 and 300);

-- There is no right of withdrawal against a private seller, so the app must not estimate one there.
alter table public.retailers
  add column sellers text not null default 'shop' check (sellers in ('shop', 'mixed', 'private'));
update public.retailers set sellers = 'private' where user_id is null and name = 'Vinted';
update public.retailers set sellers = 'mixed' where user_id is null and name in ('eBay', 'Etsy');

-- ---------------------------------------------------------------- returns
-- "Money arrived" can turn out to be too little, so the way back to waiting is open.
create or replace function public.return_transition_allowed(from_status text, to_status text) returns boolean
language sql immutable set search_path = '' as $$
  select to_status = any (case from_status
    when 'initiated'      then array['shipped', 'closed']
    when 'shipped'        then array['received', 'refund_pending', 'refunded', 'rejected', 'closed']
    when 'received'       then array['refund_pending', 'refunded', 'rejected', 'closed']
    when 'refund_pending' then array['refunded', 'rejected', 'closed']
    when 'rejected'       then array['refund_pending', 'closed']
    when 'refunded'       then array['refund_pending', 'closed']
    else array[]::text[] end)
$$;

create or replace function private.guard_return_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    if not public.return_transition_allowed(old.status, new.status) then
      raise exception 'return cannot move from % to %', old.status, new.status using errcode = 'P0001';
    end if;
    -- A rejected return frees its pieces. When it opens again, another return may have taken them.
    if old.status = 'rejected' and new.status <> 'closed' and exists (
      select 1 from public.return_items mine join public.order_items i on i.id = mine.order_item_id
       where mine.return_id = new.id and i.quantity < mine.quantity + (
         select coalesce(sum(ri.quantity), 0) from public.return_items ri join public.returns r on r.id = ri.return_id
          where ri.order_item_id = mine.order_item_id and ri.return_id <> new.id and r.status not in ('closed', 'rejected'))
    ) then
      raise exception 'return quantity exceeds what was bought' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;

-- The day a step happened comes from advance_return or record_refund through a setting of this transaction.
create or replace function private.log_return_status() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_day date := nullif(current_setting('ownly.happened_on', true), '')::date;
begin
  if tg_op = 'INSERT' then
    insert into public.return_events (user_id, return_id, to_status) values (new.user_id, new.id, new.status);
  elsif new.status is distinct from old.status then
    insert into public.return_events (user_id, return_id, from_status, to_status, happened_on)
    values (new.user_id, new.id, old.status, new.status, v_day);
  end if;
  return null;
end $$;

create or replace function public.advance_return(
  p_id uuid, p_status text, p_on date, p_received_minor bigint default null,
  p_carrier text default null, p_tracking_number text default null
) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  perform set_config('ownly.happened_on', coalesce(p_on::text, ''), true);
  update public.returns set
    status = p_status,
    shipped_on = case when p_status = 'shipped' then p_on else shipped_on end,
    received_on = case when p_status = 'received' then p_on else received_on end,
    carrier = coalesce(nullif(p_carrier, ''), carrier),
    tracking_number = coalesce(nullif(p_tracking_number, ''), tracking_number)
  where id = p_id;
  if not found then raise exception 'return not found' using errcode = 'P0002'; end if;

  if p_status = 'refunded' then
    update public.refunds set status = 'received', received_on = p_on,
      received_minor = coalesce(p_received_minor, expected_minor) where return_id = p_id;
  elsif p_status = 'refund_pending' then
    update public.refunds set status = 'pending' where return_id = p_id;
  elsif p_status in ('rejected', 'closed') then
    -- Nothing more is expected. Money that already arrived stays counted.
    update public.refunds set status = case when received_minor > 0 then 'received' else 'rejected' end where return_id = p_id;
  end if;
  perform set_config('ownly.happened_on', '', true);
end $$;

-- Sets what has arrived so far for one return, and whether the rest is still expected. Also used to correct an amount.
create or replace function public.record_refund(p_return_id uuid, p_received_minor bigint, p_on date, p_rest_open boolean) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  perform set_config('ownly.happened_on', coalesce(p_on::text, ''), true);
  update public.returns set status = case when p_rest_open then 'refund_pending' else 'refunded' end where id = p_return_id;
  if not found then raise exception 'return not found' using errcode = 'P0002'; end if;
  update public.refunds set status = case when p_rest_open then 'pending' else 'received' end,
    received_minor = p_received_minor, received_on = p_on where return_id = p_return_id;
  perform set_config('ownly.happened_on', '', true);
end $$;

-- Money back without sending anything back: a credit, a price reduction, a cancelled product.
create or replace function public.add_credit(p_order_id uuid, p_amount_minor bigint, p_on date, p_note text default null) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  if p_amount_minor is null or p_amount_minor <= 0 or p_on is null then
    raise exception 'amount and day are needed' using errcode = '22023';
  end if;
  insert into public.refunds (order_id, currency, expected_minor, received_minor, status, received_on, note)
  select o.id, o.currency, p_amount_minor, p_amount_minor, 'received', p_on, nullif(btrim(p_note), '')
  from public.orders o where o.id = p_order_id returning id into v_id;
  if v_id is null then raise exception 'order not found' using errcode = 'P0002'; end if;
  return v_id;
end $$;

-- ---------------------------------------------------------------- saving
create or replace function public.save_order(p_order jsonb, p_items jsonb, p_id uuid default null) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid := p_id;
  v_retailer uuid := nullif(p_order ->> 'retailer_id', '')::uuid;
  v_name text := btrim(p_order ->> 'retailer_name');
  v_request uuid := nullif(p_order ->> 'request_id', '')::uuid;
  v_seen timestamptz := nullif(p_order ->> 'updated_at', '')::timestamptz;
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 100 then
    raise exception 'an order needs 1 to 100 items' using errcode = '22023';
  end if;

  if v_id is null and v_request is not null then
    select id into v_id from public.orders where user_id = v_uid and request_id = v_request;
    if found then return v_id; end if;
  end if;

  if v_retailer is null then
    select id into v_retailer from public.retailers
      where lower(name) = lower(v_name) order by user_id nulls last limit 1;
    if v_retailer is null then
      insert into public.retailers (user_id, name) values (v_uid, v_name) returning id into v_retailer;
    end if;
  end if;

  if v_id is null then
    insert into public.orders (user_id, retailer_id, order_number, status, ordered_on, ordered_on_known, delivered_on, currency,
                               shipping_minor, discount_minor, total_minor, return_deadline, notes, source, is_sample,
                               bought_from_business, request_id)
    values (v_uid, v_retailer, nullif(p_order ->> 'order_number', ''), p_order ->> 'status',
            (p_order ->> 'ordered_on')::date, coalesce((p_order ->> 'ordered_on_known')::boolean, true),
            nullif(p_order ->> 'delivered_on', '')::date, p_order ->> 'currency',
            coalesce((p_order ->> 'shipping_minor')::bigint, 0), coalesce((p_order ->> 'discount_minor')::bigint, 0),
            (p_order ->> 'total_minor')::bigint, nullif(p_order ->> 'return_deadline', '')::date,
            nullif(p_order ->> 'notes', ''), coalesce(p_order ->> 'source', 'manual'),
            coalesce((p_order ->> 'is_sample')::boolean, false), (p_order ->> 'bought_from_business')::boolean, v_request)
    on conflict (user_id, request_id) where request_id is not null do nothing
    returning id into v_id;
    if v_id is null then
      -- The same form arrived twice at the same moment.
      select id into v_id from public.orders where user_id = v_uid and request_id = v_request;
      return v_id;
    end if;
  else
    update public.orders set
      retailer_id = v_retailer, order_number = nullif(p_order ->> 'order_number', ''), status = p_order ->> 'status',
      ordered_on = (p_order ->> 'ordered_on')::date,
      ordered_on_known = coalesce((p_order ->> 'ordered_on_known')::boolean, true),
      delivered_on = nullif(p_order ->> 'delivered_on', '')::date,
      currency = p_order ->> 'currency', shipping_minor = coalesce((p_order ->> 'shipping_minor')::bigint, 0),
      discount_minor = coalesce((p_order ->> 'discount_minor')::bigint, 0),
      total_minor = (p_order ->> 'total_minor')::bigint,
      return_deadline = nullif(p_order ->> 'return_deadline', '')::date, notes = nullif(p_order ->> 'notes', ''),
      bought_from_business = coalesce((p_order ->> 'bought_from_business')::boolean, bought_from_business)
    where id = v_id and (v_seen is null or updated_at = v_seen);
    if not found then
      if exists (select 1 from public.orders where id = v_id) then
        raise exception 'this order has changed since you opened it' using errcode = 'P0001';
      end if;
      raise exception 'order not found' using errcode = 'P0002';
    end if;

    -- Items that are part of a return must stay, otherwise the return would silently lose its products.
    if exists (
      select 1 from public.return_items ri where ri.order_id = v_id
        and not exists (select 1 from jsonb_array_elements(p_items) i where nullif(i ->> 'id', '')::uuid = ri.order_item_id)
    ) then
      raise exception 'an item that is part of a return cannot be removed' using errcode = 'P0001';
    end if;
    delete from public.order_items oi where oi.order_id = v_id
      and not exists (select 1 from jsonb_array_elements(p_items) i where nullif(i ->> 'id', '')::uuid = oi.id);
  end if;

  update public.order_items oi set
    name = i.value ->> 'name', quantity = (i.value ->> 'quantity')::int,
    unit_price_minor = (i.value ->> 'unit_price_minor')::bigint,
    category_id = nullif(i.value ->> 'category_id', '')::uuid, position = i.ordinality
  from jsonb_array_elements(p_items) with ordinality i
  where oi.order_id = v_id and oi.id = nullif(i.value ->> 'id', '')::uuid;

  insert into public.order_items (user_id, order_id, position, name, quantity, unit_price_minor, category_id)
  select v_uid, v_id, i.ordinality, i.value ->> 'name', (i.value ->> 'quantity')::int,
         (i.value ->> 'unit_price_minor')::bigint, nullif(i.value ->> 'category_id', '')::uuid
  from jsonb_array_elements(p_items) with ordinality i
  where nullif(i.value ->> 'id', '') is null;

  return v_id;
end $$;

-- A person's own copy of a shop keeps what kind of sellers it has.
create or replace function public.save_retailer(p_id uuid, p_website text, p_days int, p_basis text) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_shop public.retailers; v_id uuid;
begin
  if v_uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select * into v_shop from public.retailers where id = p_id;
  if not found then raise exception 'shop not found' using errcode = 'P0002'; end if;

  insert into public.retailers (user_id, name, website, return_window_days, return_window_basis, policy_checked_on, sellers)
  values (v_uid, v_shop.name, nullif(p_website, ''), p_days, p_basis, case when p_days is not null then current_date end, v_shop.sellers)
  on conflict (user_id, lower(name)) where user_id is not null
  do update set website = excluded.website, return_window_days = excluded.return_window_days,
                return_window_basis = excluded.return_window_basis, policy_checked_on = excluded.policy_checked_on,
                policy_source = null
  returning id into v_id;

  update public.orders set retailer_id = v_id where user_id = v_uid and retailer_id = p_id and p_id <> v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------- search
-- Every word has to occur somewhere, in any order. A year counts as a word.
create or replace function private.like_words(p_query text) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg('%' || replace(replace(replace(w, '\', '\\'), '%', '\%'), '_', '\_') || '%'), '{}')
  from (select w from unnest(regexp_split_to_array(btrim(coalesce(p_query, '')), '\s+')) w where w <> '' limit 8) words
$$;
grant execute on function private.like_words(text) to authenticated;

create or replace function public.search_orders(
  p_query text default null, p_status text default null, p_retailer uuid default null, p_category uuid default null,
  p_from date default null, p_to date default null, p_sort text default 'newest', p_limit int default 25, p_offset int default 0
) returns table (id uuid, total_count bigint)
language sql stable security invoker set search_path = '' as $$
  with needle as materialized (select private.like_words(p_query) as words)
  select o.id, count(*) over ()
  from public.orders o join public.retailers r on r.id = o.retailer_id cross join needle
  where (p_status is null or o.status = p_status)
    and (p_retailer is null or o.retailer_id = p_retailer)
    and (p_from is null or o.ordered_on >= p_from)
    and (p_to is null or o.ordered_on <= p_to)
    and (p_category is null or exists (select 1 from public.order_items i where i.order_id = o.id and i.category_id = p_category))
    and not exists (
      select 1 from unnest(needle.words) w
      where not (r.name ilike w or coalesce(o.order_number, '') ilike w or coalesce(o.notes, '') ilike w
                 or to_char(o.ordered_on, 'YYYY') = btrim(w, '%')
                 or exists (select 1 from public.order_items i where i.order_id = o.id and i.name ilike w)
                 or exists (select 1 from public.documents d where d.order_id = o.id and d.title ilike w)))
  order by
    case when p_sort = 'oldest' then o.ordered_on end asc,
    case when p_sort = 'highest' then o.total_minor end desc,
    o.ordered_on desc, o.created_at desc
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
$$;

-- Documents are found by their name and by the purchase they belong to.
create or replace function public.search_documents(
  p_query text default null, p_kind text default null, p_limit int default 50, p_offset int default 0
) returns table (id uuid, total_count bigint)
language sql stable security invoker set search_path = '' as $$
  with needle as materialized (select private.like_words(p_query) as words)
  select d.id, count(*) over ()
  from public.documents d left join public.orders o on o.id = d.order_id left join public.retailers r on r.id = o.retailer_id
       cross join needle
  where (p_kind is null or d.kind = p_kind)
    and not exists (
      select 1 from unnest(needle.words) w
      where not (d.title ilike w or coalesce(r.name, '') ilike w or coalesce(o.order_number, '') ilike w
                 or to_char(coalesce(o.ordered_on, d.created_at::date), 'YYYY') = btrim(w, '%')
                 or exists (select 1 from public.order_items i where i.order_id = o.id and i.name ilike w)))
  order by d.created_at desc, d.id
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
$$;

revoke execute on function public.record_refund(uuid, bigint, date, boolean), public.add_credit(uuid, bigint, date, text),
  public.search_documents(text, text, int, int) from public, anon;
grant execute on function public.record_refund(uuid, bigint, date, boolean), public.add_credit(uuid, bigint, date, text),
  public.search_documents(text, text, int, int) to authenticated;

-- ---------------------------------------------------------------- shop catalogue for visitors
-- Only the shared rows, only facts from the shops' own pages. A person's own shops stay private.
grant select (id, user_id, name, website, return_window_days, return_window_basis, return_policy_url, policy_checked_on,
              policy_note, sellers) on public.retailers to anon;
grant select on public.retailer_special_periods to anon;
create policy "shared: read by visitors" on public.retailers for select to anon using (user_id is null);
create policy "shared: read by visitors" on public.retailer_special_periods for select to anon
  using (exists (select 1 from public.retailers r where r.id = retailer_id and r.user_id is null));

-- ---------------------------------------------------------------- limits per account
-- Far above real use. They only stop one account from filling the disk for everybody.
create function private.limit_rows() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_count bigint; v_user uuid; v_max int := tg_argv[0]::int;
begin
  for v_user in select distinct user_id from added where user_id is not null loop
    execute format('select count(*) from (select 1 from public.%I where user_id = $1 limit %s) x', tg_table_name, v_max + 1)
      into v_count using v_user;
    if v_count > v_max then raise exception 'this account has reached its limit' using errcode = 'P0001'; end if;
  end loop;
  return null;
end $$;
do $$ declare t record; begin
  for t in select * from (values
    ('orders', 3000), ('order_items', 15000), ('shipments', 5000), ('shipment_events', 30000), ('returns', 3000),
    ('return_items', 10000), ('refunds', 5000), ('documents', 1000), ('warranties', 5000), ('budgets', 300),
    ('dismissed_notices', 5000), ('retailers', 1000), ('spending_categories', 200),
    ('ai_conversations', 2000), ('ai_messages', 20000), ('ai_usage', 50000)) as v (name, max_rows)
  loop
    execute format('create trigger %I after insert on public.%I referencing new table as added for each statement execute function private.limit_rows(%L)',
                   t.name || '_limit_rows', t.name, t.max_rows);
  end loop;
end $$;

-- Files go straight to storage, so the limit has to live there: 500 files and 100 MB per person.
create function private.storage_room() returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < 500 and coalesce(sum((metadata ->> 'size')::bigint), 0) < 100 * 1024 * 1024
  from storage.objects where bucket_id = 'documents' and owner_id = (select auth.uid())::text
$$;
revoke execute on function private.limit_rows(), private.storage_room() from public;
grant execute on function private.storage_room() to authenticated;
create policy "own files: room" on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'documents' or private.storage_room());

alter table public.ai_messages add constraint ai_messages_records_size check (octet_length(records::text) <= 32000);
alter table public.documents add constraint documents_extracted_size check (octet_length(extracted::text) <= 60000);
alter table public.ai_usage
  add constraint ai_usage_model_size check (char_length(model) <= 100),
  add constraint ai_usage_tokens check (input_tokens >= 0 and output_tokens >= 0);

-- Nothing with the person's id stays behind.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  delete from private.rate_limits where subject = v_uid::text;
  delete from auth.users where id = v_uid;
end $$;

-- ---------------------------------------------------------------- indexes
-- Relations include the owner, so their indexes do as well. Counting an account's rows needs the owner first.
create index order_items_order_user_idx on public.order_items (order_id, user_id);
drop index public.order_items_order_idx;
create index shipments_order_user_idx on public.shipments (order_id, user_id);
drop index public.shipments_order_idx;
create index returns_order_user_idx on public.returns (order_id, user_id);
drop index public.returns_order_idx;
create index refunds_order_user_idx on public.refunds (order_id, user_id);
drop index public.refunds_order_idx;
create index documents_order_user_idx on public.documents (order_id, user_id);
drop index public.documents_order_idx;
create index warranties_order_user_idx on public.warranties (order_id, user_id);
drop index public.warranties_order_idx;
create index shipment_events_user_idx on public.shipment_events (user_id);
create index return_items_user_idx on public.return_items (user_id);
create index ai_messages_user_idx on public.ai_messages (user_id);
-- Search compares every word with several columns of one person's rows. These two no longer take part.
drop index public.order_items_name_trgm_idx, public.orders_number_trgm_idx;
