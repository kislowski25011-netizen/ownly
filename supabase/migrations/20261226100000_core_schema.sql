-- OWNLY AI core schema.
-- Conventions (see docs/architecture/database.md):
--   * every user-owned table carries user_id and has RLS enabled
--   * child rows reference parents by (id, user_id), so a row can never point at another user's record
--   * money is an integer in the currency's minor unit (cents) plus an ISO 4217 code; never a float
--   * calendar facts (ordered_on, deadlines) are dates; events are timestamptz

create extension if not exists pg_trgm with schema extensions;
create schema if not exists private;
revoke all on schema private from public;

create or replace function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

-- ---------------------------------------------------------------- people
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  country char(2) not null default 'DE' check (country ~ '^[A-Z]{2}$'),
  locale text not null default 'de-DE' check (locale ~ '^[a-z]{2}-[A-Z]{2}$'),
  currency char(3) not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  timezone text not null default 'Europe/Berlin' check (char_length(timezone) <= 64),
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  reminder_days smallint not null default 5 check (reminder_days between 1 and 30),
  -- Sending purchase data to an external AI provider is opt-in. Null means no consent.
  ai_consent_at timestamptz,
  updated_at timestamptz not null default now()
);

create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, nullif(left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 80), ''));
  insert into public.user_preferences (user_id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------- reference data
create table public.retailers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade, -- null = shared catalogue
  name text not null check (char_length(name) between 1 and 80),
  website text check (char_length(website) <= 200),
  return_window_days smallint check (return_window_days between 0 and 730),
  return_window_basis text not null default 'delivery' check (return_window_basis in ('delivery', 'dispatch', 'order')),
  return_policy_url text check (return_policy_url ~ '^https://'),
  policy_source text check (char_length(policy_source) <= 300),
  policy_checked_on date,
  created_at timestamptz not null default now()
);
create unique index retailers_shared_name_key on public.retailers (lower(name)) where user_id is null;
create unique index retailers_user_name_key on public.retailers (user_id, lower(name)) where user_id is not null;

create table public.spending_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade, -- null = shared
  slug text not null check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null check (char_length(name) between 1 and 40),
  sort_order smallint not null default 100
);
create unique index spending_categories_shared_key on public.spending_categories (slug) where user_id is null;
create unique index spending_categories_user_key on public.spending_categories (user_id, slug) where user_id is not null;

-- ---------------------------------------------------------------- orders
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  retailer_id uuid not null references public.retailers (id),
  order_number text check (char_length(order_number) <= 80),
  status text not null default 'ordered' check (status in ('ordered', 'shipped', 'delivered', 'cancelled')),
  ordered_on date not null,
  delivered_on date,
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  shipping_minor bigint not null default 0 check (shipping_minor >= 0),
  discount_minor bigint not null default 0 check (discount_minor >= 0),
  total_minor bigint not null check (total_minor between 0 and 100000000000),
  -- Only set when the user read the deadline off the retailer. Otherwise the app estimates it.
  return_deadline date,
  notes text check (char_length(notes) <= 4000),
  source text not null default 'manual' check (source in ('manual', 'document', 'email')),
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (delivered_on is null or delivered_on >= ordered_on),
  check (return_deadline is null or return_deadline >= ordered_on)
);
create index orders_user_date_idx on public.orders (user_id, ordered_on desc, id);
create index orders_user_status_idx on public.orders (user_id, status);
create index orders_retailer_idx on public.orders (retailer_id);
create index orders_number_trgm_idx on public.orders using gin (order_number extensions.gin_trgm_ops);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  order_id uuid not null,
  position smallint not null default 0,
  name text not null check (char_length(name) between 1 and 200),
  quantity integer not null default 1 check (quantity between 1 and 999),
  unit_price_minor bigint not null default 0 check (unit_price_minor between 0 and 100000000000),
  category_id uuid references public.spending_categories (id) on delete set null,
  unique (id, user_id),
  unique (id, order_id),
  foreign key (order_id, user_id) references public.orders (id, user_id) on delete cascade
);
create index order_items_order_idx on public.order_items (order_id);
create index order_items_user_idx on public.order_items (user_id);
create index order_items_category_idx on public.order_items (category_id);
create index order_items_name_trgm_idx on public.order_items using gin (name extensions.gin_trgm_ops);

-- ---------------------------------------------------------------- shipments
create table public.shipments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  order_id uuid not null,
  carrier text not null default 'other' check (char_length(carrier) between 2 and 40),
  tracking_number text check (char_length(tracking_number) between 4 and 60),
  status text not null default 'announced'
    check (status in ('announced', 'in_transit', 'out_for_delivery', 'ready_for_pickup', 'delivered', 'problem')),
  -- Who said so. The UI must never show a user-entered status as carrier data.
  status_source text not null default 'user' check (status_source in ('user', 'carrier')),
  estimated_delivery_on date,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (order_id, user_id) references public.orders (id, user_id) on delete cascade
);
create unique index shipments_tracking_key on public.shipments (user_id, carrier, tracking_number) where tracking_number is not null;
create index shipments_order_idx on public.shipments (order_id);
create index shipments_user_status_idx on public.shipments (user_id, status);

create table public.shipment_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  shipment_id uuid not null,
  status text not null,
  description text check (char_length(description) <= 500),
  location text check (char_length(location) <= 120),
  occurred_at timestamptz not null,
  source text not null check (source in ('user', 'carrier')),
  foreign key (shipment_id, user_id) references public.shipments (id, user_id) on delete cascade
);
create index shipment_events_shipment_idx on public.shipment_events (shipment_id, occurred_at desc);
create unique index shipment_events_dedupe_key on public.shipment_events (shipment_id, occurred_at, status, source);

-- ---------------------------------------------------------------- returns and refunds
create table public.returns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  order_id uuid not null,
  status text not null default 'initiated'
    check (status in ('initiated', 'shipped', 'received', 'refund_pending', 'refunded', 'rejected', 'closed')),
  reason text check (char_length(reason) <= 300),
  carrier text check (char_length(carrier) <= 40),
  tracking_number text check (char_length(tracking_number) between 4 and 60),
  shipped_on date,
  notes text check (char_length(notes) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (id, order_id),
  foreign key (order_id, user_id) references public.orders (id, user_id) on delete cascade
);
create index returns_order_idx on public.returns (order_id);
create index returns_user_status_idx on public.returns (user_id, status);

create table public.return_items (
  return_id uuid not null,
  order_item_id uuid not null,
  order_id uuid not null,
  user_id uuid not null default auth.uid(),
  quantity integer not null check (quantity > 0),
  primary key (return_id, order_item_id),
  foreign key (return_id, user_id) references public.returns (id, user_id) on delete cascade,
  -- both sides must belong to the same order
  foreign key (return_id, order_id) references public.returns (id, order_id) on delete cascade,
  foreign key (order_item_id, order_id) references public.order_items (id, order_id) on delete cascade
);
create index return_items_item_idx on public.return_items (order_item_id);

create table public.return_events (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  return_id uuid not null,
  from_status text,
  to_status text not null,
  created_at timestamptz not null default now(),
  foreign key (return_id, user_id) references public.returns (id, user_id) on delete cascade
);
create index return_events_return_idx on public.return_events (return_id, created_at);

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  order_id uuid not null,
  return_id uuid unique,
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  expected_minor bigint not null check (expected_minor >= 0),
  received_minor bigint not null default 0 check (received_minor >= 0),
  status text not null default 'pending' check (status in ('pending', 'received', 'rejected')),
  received_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'received' or received_on is not null),
  foreign key (order_id, user_id) references public.orders (id, user_id) on delete cascade,
  foreign key (return_id, user_id) references public.returns (id, user_id) on delete cascade
);
create index refunds_user_status_idx on public.refunds (user_id, status);
create index refunds_order_idx on public.refunds (order_id);

-- Allowed return transitions. Mirrored in src/features/returns/lifecycle.ts; a test keeps them equal.
create or replace function public.return_transition_allowed(from_status text, to_status text) returns boolean
language sql immutable set search_path = '' as $$
  select to_status = any (case from_status
    when 'initiated'      then array['shipped', 'closed']
    when 'shipped'        then array['received', 'refund_pending', 'refunded', 'rejected', 'closed']
    when 'received'       then array['refund_pending', 'refunded', 'rejected', 'closed']
    when 'refund_pending' then array['refunded', 'rejected', 'closed']
    when 'rejected'       then array['refund_pending', 'closed']
    when 'refunded'       then array['closed']
    else array[]::text[] end)
$$;

create or replace function private.guard_return_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status
     and not public.return_transition_allowed(old.status, new.status) then
    raise exception 'return cannot move from % to %', old.status, new.status using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger returns_guard_status before update of status on public.returns
  for each row execute function private.guard_return_status();

-- History is written by the database only, so a client cannot invent it.
create or replace function private.log_return_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.return_events (user_id, return_id, to_status) values (new.user_id, new.id, new.status);
  elsif new.status is distinct from old.status then
    insert into public.return_events (user_id, return_id, from_status, to_status)
    values (new.user_id, new.id, old.status, new.status);
  end if;
  return null;
end $$;
create trigger returns_log_status after insert or update of status on public.returns
  for each row execute function private.log_return_status();

-- A product cannot be returned more often than it was bought.
create or replace function private.guard_return_quantity() returns trigger
language plpgsql set search_path = '' as $$
declare bought integer; already integer;
begin
  select quantity into bought from public.order_items where id = new.order_item_id for update;
  select coalesce(sum(ri.quantity), 0) into already
    from public.return_items ri join public.returns r on r.id = ri.return_id
   where ri.order_item_id = new.order_item_id and ri.return_id <> new.return_id
     and r.status not in ('closed', 'rejected');
  if already + new.quantity > bought then
    raise exception 'return quantity exceeds what was bought' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger return_items_guard_quantity before insert or update on public.return_items
  for each row execute function private.guard_return_quantity();

-- The same rule from the other side: an order edit cannot undercut a return that already exists.
create or replace function private.guard_bought_quantity() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.quantity < (
    select coalesce(sum(ri.quantity), 0) from public.return_items ri join public.returns r on r.id = ri.return_id
     where ri.order_item_id = new.id and r.status not in ('closed', 'rejected')
  ) then
    raise exception 'the quantity is lower than what is being returned' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger order_items_guard_quantity before update of quantity on public.order_items
  for each row execute function private.guard_bought_quantity();

-- Refund amounts are stored in the order's currency, so it is fixed once a refund exists.
create or replace function private.guard_order_currency() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.currency <> old.currency and exists (select 1 from public.refunds where order_id = new.id) then
    raise exception 'the currency cannot change once an order has a return' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger orders_guard_currency before update of currency on public.orders
  for each row execute function private.guard_order_currency();

-- ---------------------------------------------------------------- documents and warranties
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  order_id uuid,
  order_item_id uuid, -- optional: the product inside the order, for a manual or a warranty card
  kind text not null default 'invoice' check (kind in ('invoice', 'confirmation', 'warranty', 'manual', 'return_label', 'other')),
  title text not null check (char_length(title) between 1 and 160),
  storage_path text not null unique,
  mime_type text not null check (mime_type in ('application/pdf', 'image/png', 'image/jpeg', 'image/webp')),
  size_bytes integer not null check (size_bytes between 1 and 10485760),
  -- not_requested: never sent to AI. extracted: suggestions waiting for review. confirmed: user approved them.
  extraction_status text not null default 'not_requested' check (extraction_status in ('not_requested', 'extracted', 'confirmed', 'failed')),
  extracted jsonb,
  issued_on date,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (storage_path like user_id::text || '/%'),
  foreign key (order_id, user_id) references public.orders (id, user_id) on delete set null (order_id),
  foreign key (order_item_id, order_id) references public.order_items (id, order_id) on delete set null (order_item_id)
);
create or replace function private.clear_document_item() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.order_id is null then new.order_item_id := null; end if;
  return new;
end $$;
create trigger documents_clear_item before insert or update on public.documents
  for each row execute function private.clear_document_item();
create index documents_item_idx on public.documents (order_item_id);
create index documents_user_idx on public.documents (user_id, created_at desc);
create index documents_order_idx on public.documents (order_id);

create table public.warranties (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  order_id uuid not null,
  order_item_id uuid,
  kind text not null check (kind in ('statutory', 'manufacturer', 'retailer', 'custom')),
  provider text check (char_length(provider) <= 120),
  starts_on date not null,
  ends_on date not null,
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on),
  foreign key (order_id, user_id) references public.orders (id, user_id) on delete cascade,
  foreign key (order_item_id, order_id) references public.order_items (id, order_id) on delete cascade
);
create index warranties_user_idx on public.warranties (user_id, ends_on);
create index warranties_order_idx on public.warranties (order_id);
create index warranties_item_idx on public.warranties (order_item_id);

-- ---------------------------------------------------------------- budgets
-- One default monthly budget (no dates) plus any number of named periods with their own dates.
-- A calendar month, Ramadan or a summer holiday are all just periods the user defines.
create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  label text check (char_length(label) between 1 and 60),
  starts_on date,
  ends_on date,
  amount_minor bigint not null check (amount_minor between 0 and 100000000000),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((starts_on is null) = (ends_on is null)),
  check (ends_on is null or (ends_on >= starts_on and ends_on - starts_on <= 366)),
  check (starts_on is null or label is not null)
);
create unique index budgets_one_default_key on public.budgets (user_id) where starts_on is null;
create unique index budgets_period_key on public.budgets (user_id, starts_on, ends_on) where starts_on is not null;

-- ---------------------------------------------------------------- notices, AI, audit
-- Reminders are derived from live data; only the user's dismissal is stored.
create table public.dismissed_notices (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  notice_key text not null check (char_length(notice_key) <= 160),
  dismissed_at timestamptz not null default now(),
  primary key (user_id, notice_key)
);

create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index ai_conversations_user_idx on public.ai_conversations (user_id, updated_at desc);

create table public.ai_messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null,
  user_id uuid not null default auth.uid(),
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) <= 20000),
  records jsonb not null default '[]',
  engine text not null default 'builtin' check (engine in ('builtin', 'model')),
  created_at timestamptz not null default now(),
  foreign key (conversation_id, user_id) references public.ai_conversations (id, user_id) on delete cascade
);
create index ai_messages_conversation_idx on public.ai_messages (conversation_id, id);

create table public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  feature text not null check (feature in ('assistant', 'extraction')),
  model text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  created_at timestamptz not null default now()
);
create index ai_usage_user_idx on public.ai_usage (user_id, created_at desc);

create table public.audit_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  action text not null,
  entity text not null,
  entity_id uuid,
  created_at timestamptz not null default now()
);
create index audit_log_user_idx on public.audit_log (user_id, created_at desc);

create or replace function private.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Skipped while the account itself is being deleted: the user row is already gone.
  if exists (select 1 from auth.users where id = old.user_id) then
    insert into public.audit_log (user_id, action, entity, entity_id)
    values (old.user_id, lower(tg_op), tg_table_name, old.id);
  end if;
  return null;
end $$;
create trigger orders_audit_delete after delete on public.orders for each row execute function private.audit_row();
create trigger documents_audit_delete after delete on public.documents for each row execute function private.audit_row();
create trigger returns_audit_delete after delete on public.returns for each row execute function private.audit_row();

create table private.rate_limits (
  subject text not null,
  bucket text not null,
  window_start timestamptz not null,
  hits integer not null default 1,
  primary key (subject, bucket, window_start)
);

create table public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null check (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  locale text check (char_length(locale) <= 10),
  -- Set once double opt-in exists. Do not mail addresses where this is null.
  confirmed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index waitlist_email_key on public.waitlist (lower(email));

do $$ declare t text; begin
  foreach t in array array['profiles','user_preferences','orders','shipments','returns','refunds','documents','budgets','ai_conversations'] loop
    execute format('create trigger %I before update on public.%I for each row execute function private.touch_updated_at()', t || '_touch', t);
  end loop;
end $$;
