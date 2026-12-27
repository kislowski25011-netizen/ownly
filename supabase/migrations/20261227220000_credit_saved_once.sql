-- A credit whose answer got lost can be saved again without counting twice.
alter table public.refunds add column request_id uuid;
create unique index refunds_request_key on public.refunds (user_id, request_id) where request_id is not null;

drop function public.add_credit(uuid, bigint, date, text);
create function public.add_credit(
  p_order_id uuid, p_amount_minor bigint, p_on date, p_note text default null, p_request_id uuid default null
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  if p_amount_minor is null or p_amount_minor <= 0 or p_on is null then
    raise exception 'amount and day are needed' using errcode = '22023';
  end if;
  insert into public.refunds (order_id, currency, expected_minor, received_minor, status, received_on, note, request_id)
  select o.id, o.currency, p_amount_minor, p_amount_minor, 'received', p_on, nullif(btrim(p_note), ''), p_request_id
  from public.orders o where o.id = p_order_id
  on conflict (user_id, request_id) where request_id is not null do nothing
  returning id into v_id;
  if v_id is null and p_request_id is not null then
    select id into v_id from public.refunds where request_id = p_request_id and user_id = (select auth.uid());
  end if;
  if v_id is null then raise exception 'order not found' using errcode = 'P0002'; end if;
  return v_id;
end $$;
revoke execute on function public.add_credit(uuid, bigint, date, text, uuid) from public, anon;
grant execute on function public.add_credit(uuid, bigint, date, text, uuid) to authenticated;
