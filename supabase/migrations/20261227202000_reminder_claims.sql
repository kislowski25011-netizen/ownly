-- A reminder is claimed before it is sent and confirmed afterwards. Without this, a run that broke off in between
-- would have marked it as sent, and the person would never have heard of the deadline.
alter table public.sent_reminders add column pending boolean not null default false;
comment on column public.sent_reminders.pending is 'Claimed by a run that has not confirmed the email yet. After an hour another run may take it over.';
grant update (pending, sent_at) on public.sent_reminders to service_role;
