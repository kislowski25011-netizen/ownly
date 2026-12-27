-- A reminder is claimed before it is sent and confirmed afterwards. Without this, a run that broke off in between
-- would have marked it as sent, and the person would never have heard of the deadline.
alter table public.sent_reminders add column pending boolean not null default false;
comment on column public.sent_reminders.pending is 'Claimed by a run that has not confirmed the email yet. After an hour another run may take it over.';
grant update (pending, sent_at) on public.sent_reminders to service_role;

-- The reminder job reads orders with the same query as the app, and that now asks for the kind of product
-- (groceries get no estimate of the legal rights). Nothing else of the categories is readable for the server key.
grant select (id, slug) on public.spending_categories to service_role;
