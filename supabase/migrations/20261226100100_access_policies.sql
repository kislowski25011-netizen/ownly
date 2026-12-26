-- Row Level Security and explicit grants. New tables are not exposed automatically
-- (auto_expose_new_tables = false), so a table without a grant here is unreachable from the API.

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- Tables a user fully manages themselves.
do $$ declare t text; begin
  foreach t in array array['orders','order_items','shipments','shipment_events','returns','return_items','refunds',
                           'documents','warranties','budgets','dismissed_notices','ai_conversations'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "own rows: read" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "own rows: add" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "own rows: change" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "own rows: remove" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

-- Append-only for the user.
grant select, insert on public.ai_messages, public.ai_usage to authenticated;
create policy "own messages: read" on public.ai_messages for select to authenticated using ((select auth.uid()) = user_id);
create policy "own messages: add" on public.ai_messages for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own usage: read" on public.ai_usage for select to authenticated using ((select auth.uid()) = user_id);
create policy "own usage: add" on public.ai_usage for insert to authenticated with check ((select auth.uid()) = user_id);

-- Written by database triggers only.
grant select on public.return_events, public.audit_log to authenticated;
create policy "own history: read" on public.return_events for select to authenticated using ((select auth.uid()) = user_id);
create policy "own audit: read" on public.audit_log for select to authenticated using ((select auth.uid()) = user_id);

-- Created by the signup trigger, so there is no insert or delete.
grant select on public.profiles, public.user_preferences to authenticated;
grant update (display_name, country, locale, currency, timezone, onboarded_at) on public.profiles to authenticated;
grant update (reminder_days, ai_consent_at) on public.user_preferences to authenticated;
create policy "own profile: read" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "own profile: change" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "own preferences: read" on public.user_preferences for select to authenticated using ((select auth.uid()) = user_id);
create policy "own preferences: change" on public.user_preferences for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Shared rows (user_id null) are readable by everyone signed in; only own rows can be changed.
grant select, insert, update, delete on public.retailers, public.spending_categories to authenticated;
do $$ declare t text; begin
  foreach t in array array['retailers','spending_categories'] loop
    execute format('create policy "shared or own: read" on public.%I for select to authenticated using (user_id is null or (select auth.uid()) = user_id)', t);
    execute format('create policy "own: add" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "own: change" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "own: remove" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

-- An order or item may only use a shared retailer/category or the user's own.
-- Foreign keys ignore RLS, so this is checked explicitly.
create or replace function private.guard_reference_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'orders' then
    if not exists (select 1 from public.retailers where id = new.retailer_id and (user_id is null or user_id = new.user_id)) then
      raise exception 'unknown retailer' using errcode = '23503';
    end if;
  elsif new.category_id is not null then
    if not exists (select 1 from public.spending_categories where id = new.category_id and (user_id is null or user_id = new.user_id)) then
      raise exception 'unknown category' using errcode = '23503';
    end if;
  end if;
  return new;
end $$;
create trigger orders_guard_retailer before insert or update of retailer_id, user_id on public.orders
  for each row execute function private.guard_reference_owner();
create trigger order_items_guard_category before insert or update of category_id, user_id on public.order_items
  for each row execute function private.guard_reference_owner();

-- waitlist: no direct access at all. See join_waitlist().

-- ---------------------------------------------------------------- storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 10485760, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "own files: read" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own files: add" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own files: remove" on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
