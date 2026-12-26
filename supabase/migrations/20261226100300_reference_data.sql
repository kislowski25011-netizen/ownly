insert into public.spending_categories (slug, name, sort_order) values
  ('fashion', 'Fashion', 10), ('electronics', 'Electronics', 20), ('home', 'Home', 30), ('beauty', 'Beauty & care', 40),
  ('groceries', 'Groceries', 50), ('kids', 'Kids', 60), ('sports', 'Sports & outdoor', 70), ('media', 'Books & media', 80),
  ('hobby', 'Hobby & DIY', 90), ('other', 'Other', 1000);

-- Return windows are starting estimates from one editorial source, not verified retailer data.
-- policy_checked_on stays null until someone checks the retailer's own page; the app then says so.
insert into public.retailers (name, website, return_window_days, return_window_basis, policy_source)
select v.name, v.website, v.days, v.basis, 'mydealz.de overview of return periods, read December 2026'
from (values
  ('Zalando', 'zalando.de', 30, 'delivery'), ('About You', 'aboutyou.de', 30, 'delivery'), ('H&M', 'hm.com', 30, 'delivery'),
  ('ASOS', 'asos.com', 30, 'delivery'), ('ZARA', 'zara.com', 30, 'dispatch'), ('C&A', 'c-and-a.com', 28, 'dispatch'),
  ('IKEA', 'ikea.com', 365, 'delivery'), ('Douglas', 'douglas.de', 14, 'delivery'), ('dm', 'dm.de', 14, 'delivery'),
  ('Rossmann', 'rossmann.de', 14, 'delivery'), ('Thalia', 'thalia.de', 14, 'delivery'), ('OBI', 'obi.de', 30, 'delivery'),
  ('Hornbach', 'hornbach.de', 30, 'delivery'), ('Home24', 'home24.de', 30, 'delivery'), ('toom', 'toom.de', 90, 'delivery')
) as v (name, website, days, basis);

-- Known shops whose window varies by product or was not confirmed: no number, so no false certainty.
insert into public.retailers (name, website) values
  ('Amazon', 'amazon.de'), ('OTTO', 'otto.de'), ('MediaMarkt', 'mediamarkt.de'), ('Saturn', 'saturn.de'), ('eBay', 'ebay.de'),
  ('Kaufland', 'kaufland.de'), ('Decathlon', 'decathlon.de'), ('Nike', 'nike.com'), ('adidas', 'adidas.de'), ('Snipes', 'snipes.com'),
  ('Apple', 'apple.com'), ('Notebooksbilliger', 'notebooksbilliger.de'), ('Cyberport', 'cyberport.de'), ('Alternate', 'alternate.de'),
  ('Vinted', 'vinted.de'), ('Shein', 'shein.com'), ('Temu', 'temu.com'), ('Etsy', 'etsy.com'), ('Tchibo', 'tchibo.de'), ('Lidl', 'lidl.de');
