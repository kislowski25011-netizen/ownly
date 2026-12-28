-- Where the shop's own picture of a product lies, as the shop's mail about the order named it. The app loads it once
-- after the person has accepted the mail, saves it as their photo and removes the address again.
alter table public.order_items
  add column photo_link text check (photo_link ~ '^https://' and char_length(photo_link) <= 600);

-- A credit note belongs to the refund, so it needs a name of its own instead of "other".
alter table public.documents
  drop constraint documents_kind_check,
  add constraint documents_kind_check
    check (kind in ('invoice', 'credit_note', 'confirmation', 'warranty', 'manual', 'return_label', 'other'));
-- The ones that came with a mail before this kind existed. Their file is named after the mail.
update public.documents set kind = 'credit_note'
where kind = 'other' and storage_path = user_id::text || '/' || id::text || '.pdf' and title ~ '^(Gutschrift|Credit note) ';
