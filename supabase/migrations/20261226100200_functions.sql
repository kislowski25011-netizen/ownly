-- Multi-table writes run in one transaction inside these functions. They are SECURITY INVOKER,
-- so Row Level Security still applies to every statement.

create or replace function public.save_order(p_order jsonb, p_items jsonb, p_id uuid default null) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid := p_id;
  v_retailer uuid := nullif(p_order ->> 'retailer_id', '')::uuid;
  v_name text := btrim(p_order ->> 'retailer_name');
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 100 then
    raise exception 'an order needs 1 to 100 items' using errcode = '22023';
  end if;

  if v_retailer is null then
    select id into v_retailer from public.retailers
      where lower(name) = lower(v_name) order by user_id nulls last limit 1;
    if v_retailer is null then
      insert into public.retailers (user_id, name) values (v_uid, v_name) returning id into v_retailer;
    end if;
  end if;

  if v_id is null then
    insert into public.orders (user_id, retailer_id, order_number, status, ordered_on, delivered_on, currency,
                               shipping_minor, discount_minor, total_minor, return_deadline, notes, source, is_sample)
    values (v_uid, v_retailer, nullif(p_order ->> 'order_number', ''), p_order ->> 'status',
            (p_order ->> 'ordered_on')::date, nullif(p_order ->> 'delivered_on', '')::date, p_order ->> 'currency',
            coalesce((p_order ->> 'shipping_minor')::bigint, 0), coalesce((p_order ->> 'discount_minor')::bigint, 0),
            (p_order ->> 'total_minor')::bigint, nullif(p_order ->> 'return_deadline', '')::date,
            nullif(p_order ->> 'notes', ''), coalesce(p_order ->> 'source', 'manual'),
            coalesce((p_order ->> 'is_sample')::boolean, false))
    returning id into v_id;
  else
    update public.orders set
      retailer_id = v_retailer, order_number = nullif(p_order ->> 'order_number', ''), status = p_order ->> 'status',
      ordered_on = (p_order ->> 'ordered_on')::date, delivered_on = nullif(p_order ->> 'delivered_on', '')::date,
      currency = p_order ->> 'currency', shipping_minor = coalesce((p_order ->> 'shipping_minor')::bigint, 0),
      discount_minor = coalesce((p_order ->> 'discount_minor')::bigint, 0),
      total_minor = (p_order ->> 'total_minor')::bigint,
      return_deadline = nullif(p_order ->> 'return_deadline', '')::date, notes = nullif(p_order ->> 'notes', '')
    where id = v_id;
    if not found then raise exception 'order not found' using errcode = 'P0002'; end if;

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

create or replace function public.create_return(
  p_order_id uuid, p_items jsonb, p_expected_minor bigint, p_reason text default null, p_notes text default null
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_id uuid; v_currency char(3); v_status text;
begin
  select currency, status into v_currency, v_status from public.orders where id = p_order_id;
  if not found then raise exception 'order not found' using errcode = 'P0002'; end if;
  if v_status = 'cancelled' then raise exception 'a cancelled order cannot be returned' using errcode = 'P0001'; end if;
  if jsonb_array_length(p_items) = 0 then raise exception 'choose at least one item' using errcode = '22023'; end if;

  insert into public.returns (order_id, reason, notes)
  values (p_order_id, nullif(p_reason, ''), nullif(p_notes, '')) returning id into v_id;
  insert into public.return_items (return_id, order_item_id, order_id, quantity)
  select v_id, (i ->> 'order_item_id')::uuid, p_order_id, (i ->> 'quantity')::int from jsonb_array_elements(p_items) i;
  insert into public.refunds (order_id, return_id, currency, expected_minor)
  values (p_order_id, v_id, v_currency, p_expected_minor);
  return v_id;
end $$;

create or replace function public.advance_return(
  p_id uuid, p_status text, p_on date, p_received_minor bigint default null,
  p_carrier text default null, p_tracking_number text default null
) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  update public.returns set
    status = p_status,
    shipped_on = case when p_status = 'shipped' then p_on else shipped_on end,
    carrier = coalesce(nullif(p_carrier, ''), carrier),
    tracking_number = coalesce(nullif(p_tracking_number, ''), tracking_number)
  where id = p_id;
  if not found then raise exception 'return not found' using errcode = 'P0002'; end if;

  if p_status = 'refunded' then
    update public.refunds set status = 'received', received_on = p_on,
      received_minor = coalesce(p_received_minor, expected_minor) where return_id = p_id;
  elsif p_status = 'rejected' then
    update public.refunds set status = 'rejected' where return_id = p_id;
  elsif p_status = 'refund_pending' then
    update public.refunds set status = 'pending' where return_id = p_id;
  elsif p_status = 'closed' then
    -- Closing without a refund means no money is expected any more.
    update public.refunds set status = 'rejected' where return_id = p_id and status = 'pending';
  end if;
end $$;

-- Search across retailer, order number and product names. Returns ids plus the total for paging.
create or replace function public.search_orders(
  p_query text default null, p_status text default null, p_retailer uuid default null, p_category uuid default null,
  p_from date default null, p_to date default null, p_sort text default 'newest', p_limit int default 25, p_offset int default 0
) returns table (id uuid, total_count bigint)
language sql stable security invoker set search_path = '' as $$
  with needle as (
    select '%' || replace(replace(replace(btrim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%' as q
  )
  select o.id, count(*) over ()
  from public.orders o join public.retailers r on r.id = o.retailer_id, needle
  where (p_status is null or o.status = p_status)
    and (p_retailer is null or o.retailer_id = p_retailer)
    and (p_from is null or o.ordered_on >= p_from)
    and (p_to is null or o.ordered_on <= p_to)
    and (p_category is null or exists (select 1 from public.order_items i where i.order_id = o.id and i.category_id = p_category))
    and (nullif(btrim(p_query), '') is null or r.name ilike needle.q or o.order_number ilike needle.q or o.notes ilike needle.q
         or exists (select 1 from public.order_items i where i.order_id = o.id and i.name ilike needle.q))
  order by
    case when p_sort = 'oldest' then o.ordered_on end asc,
    case when p_sort = 'highest' then o.total_minor end desc,
    o.ordered_on desc, o.created_at desc
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
$$;

-- Fixed-window limiter. The caller cannot choose the subject: it is always the signed-in user.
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

-- Always succeeds for a valid address, so it never reveals who is already on the list.
create or replace function public.join_waitlist(p_email text, p_locale text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.waitlist where created_at > now() - interval '1 minute') >= 60 then
    raise exception 'too many requests' using errcode = 'P0001';
  end if;
  insert into public.waitlist (email, locale) values (lower(btrim(p_email)), left(p_locale, 10)) on conflict do nothing;
end $$;

-- Deletes the signed-in account. Every user-owned row goes with it by cascade.
-- Stored files are removed by the server action first, through the Storage API.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  delete from auth.users where id = v_uid;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.save_order(jsonb, jsonb, uuid) to authenticated;
grant execute on function public.create_return(uuid, jsonb, bigint, text, text) to authenticated;
grant execute on function public.advance_return(uuid, text, date, bigint, text, text) to authenticated;
grant execute on function public.search_orders(text, text, uuid, uuid, date, date, text, int, int) to authenticated;
grant execute on function public.return_transition_allowed(text, text) to authenticated;
grant execute on function public.consume_rate_limit(text) to authenticated;
grant execute on function public.delete_my_account() to authenticated;
grant execute on function public.join_waitlist(text, text) to anon, authenticated;
-- Trigger functions live in "private" and call public.return_transition_allowed as the user.
grant usage on schema private to authenticated;
