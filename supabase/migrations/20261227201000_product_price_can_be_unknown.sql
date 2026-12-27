-- People often know what they paid in total, not what each product cost. Such a product is saved without a price instead
-- of with 0,00: unit_price_minor stays 0 so that every sum still works, and price_known says that the 0 is no price.
alter table public.order_items
  add column price_known boolean not null default true,
  add constraint order_items_unknown_price check (price_known or unit_price_minor = 0);

-- Unchanged apart from price_known.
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
    price_known = coalesce((i.value ->> 'price_known')::boolean, true),
    category_id = nullif(i.value ->> 'category_id', '')::uuid, position = i.ordinality
  from jsonb_array_elements(p_items) with ordinality i
  where oi.order_id = v_id and oi.id = nullif(i.value ->> 'id', '')::uuid;

  insert into public.order_items (user_id, order_id, position, name, quantity, unit_price_minor, price_known, category_id)
  select v_uid, v_id, i.ordinality, i.value ->> 'name', (i.value ->> 'quantity')::int,
         (i.value ->> 'unit_price_minor')::bigint, coalesce((i.value ->> 'price_known')::boolean, true),
         nullif(i.value ->> 'category_id', '')::uuid
  from jsonb_array_elements(p_items) with ordinality i
  where nullif(i.value ->> 'id', '') is null;

  return v_id;
end $$;
