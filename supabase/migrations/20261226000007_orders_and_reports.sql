create function private.order_view(p_order public.orders) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select to_jsonb(p_order) - 'family_id' || jsonb_build_object(
    'buyer_name', (select display_name from public.members where id = p_order.buyer_id),
    'items', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'item_id', oi.item_id, 'name', oi.name, 'quantity', oi.quantity, 'unit', oi.unit,
        'price', oi.price, 'status', i.status
      ) order by oi.name, oi.id), '[]')
      from public.order_items oi join public.items i on i.id = oi.item_id
      where oi.order_id = p_order.id
    ))
$$;

create function private.require_order(p_order_id uuid, p_family_id uuid) returns public.orders
language plpgsql security definer set search_path = ''
as $$
declare
  v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order_id and family_id = p_family_id for update;
  if not found then raise exception 'no_encontrado'; end if;
  return v_order;
end $$;

-- A month starts at local midnight in the family timezone.
create function private.month_orders(p_family_id uuid, p_month date) returns setof public.orders
language sql stable security definer set search_path = ''
as $$
  select o.* from public.orders o join public.families f on f.id = o.family_id
  where o.family_id = p_family_id
    and o.purchased_at >= p_month::timestamp at time zone f.timezone
    and o.purchased_at < (p_month + interval '1 month') at time zone f.timezone
$$;

create function public.get_order(p_order_id uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.members := private.require_member('{admin,gestor,miembro}');
  v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order_id and family_id = v_me.family_id;
  if not found then raise exception 'no_encontrado'; end if;
  return private.order_view(v_order);
end $$;

create function public.list_orders(
  p_month date, p_after_purchased_at timestamptz, p_after_id uuid, p_limit integer
) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me public.members := private.require_member('{admin,gestor,miembro}');
begin
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'item', private.order_view(page::public.orders),
      'key', jsonb_build_array(page.purchased_at, page.id)
    ) order by page.purchased_at desc, page.id desc), '[]')
    from (
      select o.* from (
        select * from private.month_orders(v_me.family_id, p_month) where p_month is not null
        union all
        select * from public.orders where family_id = v_me.family_id and p_month is null
      ) o
      where p_after_id is null or (o.purchased_at, o.id) < (p_after_purchased_at, p_after_id)
      order by o.purchased_at desc, o.id desc
      limit p_limit
    ) page
  );
end $$;

-- Items are locked in id order so two overlapping orders cannot deadlock.
create function public.create_order(p_order jsonb, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.members := private.require_member('{admin,gestor,miembro}');
  v_order public.orders;
  v_item public.items;
  v_line record;
begin
  if coalesce(jsonb_array_length(p_items), 0) = 0
    or (p_order->>'shipping_cost')::numeric > (p_order->>'total')::numeric then
    raise exception 'datos_invalidos';
  end if;

  insert into public.orders (
    family_id, buyer_id, store_name, store_url, order_number, purchased_at,
    estimated_delivery, currency, shipping_cost, total, note
  ) values (
    v_me.family_id, v_me.id, p_order->>'store_name', p_order->>'store_url', p_order->>'order_number',
    coalesce((p_order->>'purchased_at')::timestamptz, now()), (p_order->>'estimated_delivery')::date,
    p_order->>'currency', (p_order->>'shipping_cost')::numeric, (p_order->>'total')::numeric, p_order->>'note'
  ) returning * into v_order;

  for v_line in
    select * from jsonb_to_recordset(p_items) as line(item_id uuid, price numeric) order by item_id
  loop
    v_item := private.require_item(v_line.item_id, v_me.family_id);
    if v_item.status = 'reservado' and v_item.claimed_by <> v_me.id then
      raise exception 'ya_reservado' using detail =
        (select display_name from public.members where id = v_item.claimed_by);
    end if;
    if v_item.status not in ('falta', 'reservado') then raise exception 'no_disponible'; end if;

    insert into public.order_items (order_id, item_id, name, quantity, unit, price)
    values (v_order.id, v_item.id, v_item.name, v_item.quantity, v_item.unit, v_line.price);
    update public.items set status = 'comprado', claimed_by = v_me.id, claimed_at = coalesce(claimed_at, now())
    where id = v_item.id;
  end loop;

  return private.order_view(v_order);
end $$;

-- A key that is present replaces the value, even with null; a missing key keeps it.
create function public.update_order(p_order_id uuid, p_changes jsonb, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.members := private.require_member('{admin,gestor,miembro}');
  v_order public.orders := private.require_order(p_order_id, v_me.family_id);
  v_new public.orders;
  v_line record;
begin
  if v_me.role = 'miembro' and v_order.buyer_id <> v_me.id then raise exception 'sin_permiso'; end if;
  if v_order.status = 'cancelado' then raise exception 'no_disponible'; end if;

  v_new := jsonb_populate_record(v_order, p_changes
    - array['id', 'family_id', 'buyer_id', 'status']);
  if v_new.shipping_cost > v_new.total then raise exception 'datos_invalidos'; end if;

  update public.orders set
    store_name = v_new.store_name, store_url = v_new.store_url, order_number = v_new.order_number,
    purchased_at = v_new.purchased_at, estimated_delivery = v_new.estimated_delivery,
    currency = v_new.currency, shipping_cost = v_new.shipping_cost, total = v_new.total, note = v_new.note
  where id = p_order_id returning * into v_order;

  for v_line in select * from jsonb_to_recordset(p_items) as line(item_id uuid, price numeric) loop
    update public.order_items set price = v_line.price
    where order_id = p_order_id and item_id = v_line.item_id;
    if not found then raise exception 'no_encontrado'; end if;
  end loop;

  return private.order_view(v_order);
end $$;

create function public.deliver_order(p_order_id uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.members := private.require_member('{admin,gestor}');
  v_order public.orders := private.require_order(p_order_id, v_me.family_id);
begin
  if v_order.status <> 'comprado' then raise exception 'no_disponible'; end if;

  update public.items set status = 'entregado', delivered_at = now()
  where status = 'comprado' and id in (select item_id from public.order_items where order_id = p_order_id);
  update public.orders set status = 'entregado' where id = p_order_id returning * into v_order;
  return private.order_view(v_order);
end $$;

create function public.cancel_order(p_order_id uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.members := private.require_member('{admin,gestor,miembro}');
  v_order public.orders := private.require_order(p_order_id, v_me.family_id);
begin
  if v_me.role = 'miembro' and v_order.buyer_id <> v_me.id then raise exception 'sin_permiso'; end if;
  if v_order.status <> 'comprado' then raise exception 'no_disponible'; end if;

  update public.items set status = 'falta', claimed_by = null, claimed_at = null
  where status = 'comprado' and id in (select item_id from public.order_items where order_id = p_order_id);
  update public.orders set status = 'cancelado' where id = p_order_id returning * into v_order;
  return private.order_view(v_order);
end $$;

-- The order is locked before the item, as in the order functions. Without that lock two
-- simultaneous deliveries of the last items could both leave the order as bought.
create or replace function public.deliver_item(p_item_id uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.members := private.require_member('{admin,gestor}');
  v_item public.items;
  v_order_id uuid;
begin
  select o.id into v_order_id from public.orders o
  join public.order_items oi on oi.order_id = o.id
  where oi.item_id = p_item_id and o.family_id = v_me.family_id and o.status = 'comprado'
  for update of o;

  v_item := private.require_item(p_item_id, v_me.family_id);
  if v_item.status <> 'comprado' then raise exception 'no_disponible'; end if;

  update public.items set status = 'entregado', delivered_at = now()
  where id = p_item_id returning * into v_item;

  update public.orders set status = 'entregado'
  where id = v_order_id and not exists (
    select 1 from public.order_items oi join public.items i on i.id = oi.item_id
    where oi.order_id = v_order_id and i.status <> 'entregado'
  );
  return private.item_view(v_item, v_me.role);
end $$;

-- All sums happen here, in numeric, and each currency is kept apart.
create function public.monthly_report(p_month date) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me public.members := private.require_member('{admin,gestor,miembro}');
  v_previous date := (p_month - interval '1 month')::date;
begin
  return (
    with bought as (
      select * from private.month_orders(v_me.family_id, p_month) where status <> 'cancelado'
    ), before as (
      select * from private.month_orders(v_me.family_id, v_previous) where status <> 'cancelado'
    ), lines as (
      select oi.*, o.currency, o.store_name, o.purchased_at, i.status as item_status
      from bought o
      join public.order_items oi on oi.order_id = o.id
      join public.items i on i.id = oi.item_id
    ), totals as (
      select currency,
        coalesce(sum(total) filter (where is_current), 0) as total,
        count(*) filter (where is_current) as order_count,
        coalesce(sum(total) filter (where not is_current), 0) as previous_total
      from (
        select currency, total, true as is_current from bought
        union all
        select currency, total, false from before
      ) both_months
      group by currency
    ), members as (
      select o.buyer_id, m.display_name, o.currency, sum(o.total) as total, count(*) as order_count
      from bought o join public.members m on m.id = o.buyer_id
      group by o.buyer_id, m.display_name, o.currency
    ), priced as (
      select lower(btrim(name)) as name_key, lower(btrim(unit)) as unit_key, currency, sum(price) as total
      from lines where price is not null
      group by 1, 2, 3
    ), products as (
      select lower(btrim(name)) as name_key, lower(btrim(unit)) as unit_key,
        min(btrim(name)) as name, min(btrim(unit)) as unit, sum(quantity) as quantity,
        count(*) filter (where price is null) as without_price
      from lines
      group by 1, 2
    )
    select jsonb_build_object(
      'month', to_char(p_month, 'YYYY-MM'),
      'order_count', (select count(*) from bought),
      'items_without_price', (select count(*) from lines where price is null),
      'totals', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'currency', currency, 'total', total, 'order_count', order_count,
          'previous_total', previous_total, 'difference', total - previous_total
        ) order by currency), '[]') from totals),
      'previous', jsonb_build_object(
        'month', to_char(v_previous, 'YYYY-MM'), 'order_count', (select count(*) from before)),
      'members', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'member_id', buyer_id, 'name', display_name, 'currency', currency,
          'total', total, 'order_count', order_count
        ) order by display_name, buyer_id, currency), '[]') from members),
      'products', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'name', p.name, 'unit', p.unit, 'quantity', p.quantity, 'without_price', p.without_price,
          'prices', (
            select coalesce(jsonb_agg(jsonb_build_object('currency', currency, 'total', total) order by currency), '[]')
            from priced where priced.name_key = p.name_key and priced.unit_key = p.unit_key)
        ) order by p.name_key, p.unit_key), '[]') from products p),
      'delivered', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'order_id', order_id, 'store_name', store_name, 'name', name, 'quantity', quantity, 'unit', unit
        ) order by purchased_at, name, id), '[]') from lines where item_status = 'entregado'),
      'in_transit', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'order_id', order_id, 'store_name', store_name, 'name', name, 'quantity', quantity, 'unit', unit
        ) order by purchased_at, name, id), '[]') from lines where item_status <> 'entregado')
    )
  );
end $$;

create function public.export_orders(p_month date) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me public.members := private.require_member('{admin,gestor,miembro}');
begin
  return (
    select coalesce(jsonb_agg(
      private.order_view(o) || jsonb_build_object('date', (o.purchased_at at time zone f.timezone)::date)
      order by o.purchased_at, o.id), '[]')
    from private.month_orders(v_me.family_id, p_month) o
    join public.families f on f.id = o.family_id
    where o.status <> 'cancelado'
  );
end $$;

revoke all on function
  private.order_view(public.orders), private.require_order(uuid, uuid), private.month_orders(uuid, date)
from public;

do $$
declare
  signature regprocedure;
begin
  for signature in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'get_order', 'list_orders', 'create_order', 'update_order', 'deliver_order', 'cancel_order',
      'monthly_report', 'export_orders'
    )
  loop
    execute format('revoke all on function %s from public, anon', signature);
    execute format('grant execute on function %s to authenticated', signature);
  end loop;
end $$;
