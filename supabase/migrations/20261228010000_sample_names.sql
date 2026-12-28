-- The sample orders got real catalogue photos. Two products had none, so they became others. This renames them where
-- samples are already loaded. Only rows of sample orders with exactly these names change.
update public.order_items i
set name = n.new
from public.orders o,
  (values
    ('Linen shirt, white', 'T-shirt, black'),
    ('Leinenhemd, weiß', 'T-Shirt, schwarz'),
    ('Cookbook', 'Notebook, black'),
    ('Kochbuch', 'Notizbuch, schwarz')
  ) as n (old, new)
where o.id = i.order_id and o.is_sample and i.name = n.old;
