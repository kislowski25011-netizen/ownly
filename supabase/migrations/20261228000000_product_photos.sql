-- A person can add their own photo to a product they bought. The file lies in the private bucket next to the documents,
-- in the folder "photos", so the same rules, the same limit and the same removal of an account apply to it.
-- The path can only point into the owner's own folder.
alter table public.order_items
  add column photo_path text,
  add constraint order_items_photo_path check (
    photo_path ~ '^[0-9a-f-]{36}/photos/[0-9a-f-]{36}\.(jpg|png|webp)$' and split_part(photo_path, '/', 1) = user_id::text
  );

-- Unchanged apart from the new order "lowest".
create or replace function public.search_orders(
  p_query text default null, p_status text default null, p_retailer uuid default null, p_category uuid default null,
  p_from date default null, p_to date default null, p_sort text default 'newest', p_limit int default 25, p_offset int default 0
) returns table (id uuid, total_count bigint)
language sql stable security invoker set search_path = '' as $$
  with needle as materialized (select private.like_words(p_query) as words)
  select o.id, count(*) over ()
  from public.orders o join public.retailers r on r.id = o.retailer_id cross join needle
  where (p_status is null or o.status = p_status)
    and (p_retailer is null or o.retailer_id = p_retailer)
    and (p_from is null or o.ordered_on >= p_from)
    and (p_to is null or o.ordered_on <= p_to)
    and (p_category is null or exists (select 1 from public.order_items i where i.order_id = o.id and i.category_id = p_category))
    and not exists (
      select 1 from unnest(needle.words) w
      where not (r.name ilike w or coalesce(o.order_number, '') ilike w or coalesce(o.notes, '') ilike w
                 or to_char(o.ordered_on, 'YYYY') = btrim(w, '%')
                 or exists (select 1 from public.order_items i where i.order_id = o.id and i.name ilike w)
                 or exists (select 1 from public.documents d where d.order_id = o.id and d.title ilike w)))
  order by
    case when p_sort = 'oldest' then o.ordered_on end asc,
    case when p_sort = 'highest' then o.total_minor end desc,
    case when p_sort = 'lowest' then o.total_minor end asc,
    o.ordered_on desc, o.created_at desc
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
$$;
