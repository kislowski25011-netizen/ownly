-- Budgets for single months, a user's own shop rules, and email reminders.

-- ---------------------------------------------------------------- month budgets
-- A month budget is an ordinary period that covers exactly one calendar month. Its label is the month as
-- "YYYY-MM", so the app can show the name in the user's language. An amount of null removes it.
create or replace function public.set_month_budgets(p_months jsonb, p_currency text) returns void
language plpgsql security invoker set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); m record; v_start date; v_end date;
begin
  if v_uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if jsonb_typeof(p_months) <> 'array' or jsonb_array_length(p_months) not between 1 and 24 then
    raise exception 'send 1 to 24 months' using errcode = '22023';
  end if;
  for m in select x ->> 'month' as month, (x ->> 'amount_minor')::bigint as amount from jsonb_array_elements(p_months) x loop
    if m.month !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'unknown month' using errcode = '22023'; end if;
    v_start := (m.month || '-01')::date;
    v_end := (v_start + interval '1 month - 1 day')::date;
    if m.amount is null then
      delete from public.budgets where user_id = v_uid and starts_on = v_start and ends_on = v_end;
    else
      insert into public.budgets (user_id, label, starts_on, ends_on, amount_minor, currency)
      values (v_uid, m.month, v_start, v_end, m.amount, p_currency)
      on conflict (user_id, starts_on, ends_on) where starts_on is not null
      do update set amount_minor = excluded.amount_minor, currency = excluded.currency;
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------- shop rules
-- Changing a shared shop creates the user's own copy and moves their orders to it. Nobody else is affected.
create or replace function public.save_retailer(p_id uuid, p_website text, p_days int, p_basis text) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_shop public.retailers; v_id uuid;
begin
  if v_uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select * into v_shop from public.retailers where id = p_id;
  if not found then raise exception 'shop not found' using errcode = 'P0002'; end if;

  insert into public.retailers (user_id, name, website, return_window_days, return_window_basis, policy_checked_on)
  values (v_uid, v_shop.name, nullif(p_website, ''), p_days, p_basis, case when p_days is not null then current_date end)
  on conflict (user_id, lower(name)) where user_id is not null
  do update set website = excluded.website, return_window_days = excluded.return_window_days,
                return_window_basis = excluded.return_window_basis, policy_checked_on = excluded.policy_checked_on,
                policy_source = null
  returning id into v_id;

  update public.orders set retailer_id = v_id where user_id = v_uid and retailer_id = p_id and p_id <> v_id;
  return v_id;
end $$;

revoke execute on function public.set_month_budgets(jsonb, text), public.save_retailer(uuid, text, int, text) from public, anon;
grant execute on function public.set_month_budgets(jsonb, text), public.save_retailer(uuid, text, int, text) to authenticated;

-- ---------------------------------------------------------------- email reminders
alter table public.user_preferences add column email_reminders boolean not null default false; -- opt-in
grant update (email_reminders) on public.user_preferences to authenticated;

-- One row per reminder that was emailed, so nobody gets the same one twice.
create table public.sent_reminders (
  user_id uuid not null references auth.users (id) on delete cascade,
  notice_key text not null check (char_length(notice_key) <= 160),
  sent_at timestamptz not null default now(),
  primary key (user_id, notice_key)
);
alter table public.sent_reminders enable row level security;
revoke all on public.sent_reminders from anon, authenticated;
grant select on public.sent_reminders to authenticated;
create policy "own reminders: read" on public.sent_reminders for select to authenticated using ((select auth.uid()) = user_id);

-- The server key is used by the reminder job only. It skips Row Level Security, so it gets no more than that job needs.
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('revoke all on public.%I from service_role', t);
  end loop;
end $$;
grant select on public.profiles, public.user_preferences, public.retailers, public.orders, public.order_items,
  public.shipments, public.shipment_events, public.returns, public.return_items, public.return_events, public.refunds,
  public.warranties, public.documents, public.dismissed_notices to service_role;
grant update (email_reminders) on public.user_preferences to service_role;
grant select, insert, delete on public.sent_reminders to service_role;
