-- Return periods read on the shops' own pages, with the address and the day of the page.
-- They stay estimates: exceptions exist in every shop, so the app shows the source and never calls the date certain.
alter table public.retailers add column policy_note text check (char_length(policy_note) between 1 and 300);

-- Longer periods for a limited time, such as before Christmas. Each one is a row that a shop announced itself.
-- The code knows no holiday: without a row there is no extension.
create table public.retailer_special_periods (
  id uuid primary key default gen_random_uuid(),
  retailer_id uuid not null references public.retailers (id) on delete cascade,
  counted_on text not null check (counted_on in ('order', 'delivery')), -- which date must lie between from_on and to_on
  from_on date not null,
  to_on date not null check (to_on >= from_on),
  until_on date check (until_on >= to_on),
  days smallint check (days between 1 and 730),
  policy_url text not null check (policy_url ~ '^https://'),
  checked_on date not null,
  check (num_nonnulls(until_on, days) = 1),
  unique (retailer_id, counted_on, from_on)
);
alter table public.retailer_special_periods enable row level security;
revoke all on public.retailer_special_periods from anon, authenticated, service_role;
grant select on public.retailer_special_periods to authenticated, service_role;
create policy "shared: read" on public.retailer_special_periods for select to authenticated
  using (exists (select 1 from public.retailers r where r.id = retailer_id and r.user_id is null));

insert into public.retailers
  (name, website, return_window_days, return_window_basis, return_policy_url, policy_checked_on, policy_note)
values
  ('Zalando', 'zalando.de', 30, 'delivery', 'https://www.zalando.de/zalando-terms', '2026-12-26',
    'Opened hygiene products, custom-made items and vouchers are excluded.'),
  ('OTTO', 'otto.de', 30, 'delivery', 'https://d.otto.de/files/20260901_OTTO_Market_AGB.pdf', '2026-12-26',
    'Digital, custom-made and unsealed products are excluded.'),
  ('MediaMarkt', 'mediamarkt.de', 30, 'delivery', 'https://www.mediamarkt.de/de/service/umtausch-rueckgabe', '2026-12-26',
    'Other sellers on the marketplace have their own rules.'),
  ('Saturn', 'saturn.de', 30, 'delivery', 'https://www.saturn.de/de/service/umtausch-rueckgabe', '2026-12-26',
    'Other sellers on the marketplace have their own rules.'),
  ('About You', 'aboutyou.de', 30, 'delivery', 'https://en.aboutyou.de/h/ruecksendung-erstattung/q-360014814239', '2026-12-26',
    'Second Love items: only 14 days.'),
  ('H&M', 'hm.com', 30, 'delivery', 'https://www2.hm.com/de_de/customer-service/withdrawal.html', '2026-12-26',
    'Sale and last chance items: only 14 days.'),
  ('ASOS', 'asos.com', 28, 'delivery',
    'https://www.asos.com/de/kundenservice/ruecksendungen-rueckerstattungen/wie-lauten-eure-ruecksendebestimmungen/', '2026-12-26',
    'Opened beauty products and items sold by partner brands have other rules.'),
  ('ZARA', 'zara.com', 30, 'dispatch', 'https://www.zara.com/de/de/help-center/HowToReturn', '2026-12-26', null),
  ('C&A', 'c-and-a.com', 28, 'dispatch', 'https://www.c-and-a.com/de/de/shop/service/ruecksendung-reklamation/ruecksendung', '2026-12-26',
    'Sending something back costs a fee.'),
  ('IKEA', 'ikea.com', 365, 'order', 'https://www.ikea.com/de/de/customer-service/returns-claims/', '2026-12-26',
    'Only unused. Cut goods, plants and second-hand items are excluded.'),
  ('Douglas', 'douglas.de', 14, 'delivery', 'https://www.douglas.de/de/cp/helpv2howcanireturnaorder/help-how-can-i-return-a-order', '2026-12-26', null),
  ('Thalia', 'thalia.de', 14, 'delivery', 'https://www.thalia.de/hilfe/rechtliches/agb', '2026-12-26', null),
  ('OBI', 'obi.de', 30, 'delivery', 'https://www.obi.de/info/rueckgabe', '2026-12-26',
    'Cut and custom-made goods are excluded. Other sellers on the marketplace have their own rules.'),
  ('Hornbach', 'hornbach.de', 30, 'delivery', 'https://media.hornbach.de/cms/de/hornbach-agb-im-onlinehandel.pdf', '2026-12-26',
    'Only unused and in the original packaging. Other sellers on the marketplace have their own rules.'),
  ('Home24', 'home24.de', 30, 'delivery', 'https://www.home24.de/serviceversprechen/', '2026-12-26', null),
  ('toom', 'toom.de', 14, 'delivery',
    'https://toom.de/fileadmin/contentseiten/AGBs/2026/2._Allgemeine_Geschaeftsbedigungen_fuer_den_toom_Online_Shop.pdf', '2026-12-26', null),
  ('Decathlon', 'decathlon.de', 30, 'order',
    'https://www.decathlon.de/c/legal/retoure-decathlon-deutschland_2bf04054-8df4-4c53-ba5f-05640c859ffd', '2026-12-26',
    'Partner products go back to the partner.'),
  ('Nike', 'nike.com', 30, 'delivery', 'https://www.nike.com/de/help/a/ruckgaberichtlinie', '2026-12-26', 'Personalised items are excluded.'),
  ('Apple', 'apple.com', 14, 'delivery', 'https://www.apple.com/de/shop/help/returns_refund', '2026-12-26', null),
  ('Lidl', 'lidl.de', 30, 'delivery', 'https://www.lidl.de/c/allgemeine-geschaeftsbedingungen-onlineshop/s10005181', '2026-12-26',
    'Some items: 90 days. The product page says which.'),
  ('Tchibo', 'tchibo.de', 30, 'delivery', 'https://www.tchibo.de/documents/allgemeine-geschaftsbedingungen-08-10-26.pdf', '2026-12-27',
    'Food such as coffee is excluded.'),
  ('Notebooksbilliger', 'notebooksbilliger.de', 14, 'delivery', 'https://www.notebooksbilliger.de/infocenter/section/conditions', '2026-12-27', null),
  ('Alternate', 'alternate.de', 14, 'delivery', 'https://www.alternate.de/HILFE/ALTERNATE/Widerrufsrecht', '2026-12-25', null),
  ('Temu', 'temu.com', 90, 'order', 'https://www.temu.com/de/return-and-refund-policy.html', '2026-12-27',
    'Some electronics and large appliances: 45 or 60 days. The product page says which.'),
  ('Snipes', 'snipes.com', 30, 'order', 'https://www.snipes.com/de-de/termsandconditions', '2026-12-26',
    'Only undamaged and in the original packaging.'),
  ('bonprix', 'bonprix.de', 30, 'delivery', 'https://www.bonprix.de/service/ruecksendung/', '2026-12-27', null),
  ('Breuninger', 'breuninger.com', 30, 'delivery', 'https://www.breuninger.com/de/service/terms-of-service/', '2026-12-27',
    'Sending something back costs a fee.'),
  ('Deichmann', 'deichmann.com', 30, 'delivery', 'https://www.deichmann.com/de-de/faq-returns', '2026-12-26',
    'Partner products go back to the partner.'),
  ('Galaxus', 'galaxus.de', 30, 'delivery', 'https://www.galaxus.de/de/guide/7', '2026-10-23',
    'Some items only unopened or not at all. The product page says which.')
on conflict (lower(name)) where user_id is null do update set
  return_window_days = excluded.return_window_days, return_window_basis = excluded.return_window_basis,
  return_policy_url = excluded.return_policy_url, policy_checked_on = excluded.policy_checked_on,
  policy_note = excluded.policy_note, policy_source = null;

insert into public.retailer_special_periods (retailer_id, counted_on, from_on, to_on, until_on, days, policy_url, checked_on)
select r.id, v.counted_on, v.from_on::date, v.to_on::date, v.until_on::date, v.days, v.url, v.checked_on::date
from (values
  ('MediaMarkt', 'order', '2026-10-27', '2026-12-01', '2026-12-31', null::smallint,
    'https://www.mediamarkt.de/de/service/umtausch-rueckgabe', '2026-12-26'),
  ('Saturn', 'order', '2026-10-27', '2026-12-01', '2026-12-31', null,
    'https://www.saturn.de/de/service/umtausch-rueckgabe', '2026-12-26'),
  ('ASOS', 'order', '2026-11-16', '2026-12-18', '2027-01-18', null,
    'https://www.asos.com/de/kundenservice/ruecksendungen-rueckerstattungen/wie-lauten-eure-ruecksendebestimmungen/', '2026-12-26'),
  ('Nike', 'order', '2026-11-01', '2026-12-31', null, 60,
    'https://www.nike.com/de/help/a/ruckgaberichtlinie', '2026-12-26'),
  ('Apple', 'delivery', '2026-11-06', '2026-12-25', '2027-01-08', null,
    'https://www.apple.com/de/shop/help/returns_refund', '2026-12-26')
) as v (shop, counted_on, from_on, to_on, until_on, days, url, checked_on)
join public.retailers r on r.name = v.shop and r.user_id is null;
