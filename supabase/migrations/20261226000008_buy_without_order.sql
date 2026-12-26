-- The family does not record prices or stores: an item is marked as bought on its own.
create function public.buy_item(p_item_id uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.members := private.require_member('{admin,gestor,miembro}');
  v_item public.items := private.require_item(p_item_id, v_me.family_id);
begin
  if v_item.status = 'reservado' and v_item.claimed_by <> v_me.id then
    raise exception 'ya_reservado' using detail =
      (select display_name from public.members where id = v_item.claimed_by);
  end if;
  if v_item.status not in ('falta', 'reservado') then raise exception 'no_disponible'; end if;

  update public.items set status = 'comprado', claimed_by = v_me.id, claimed_at = coalesce(claimed_at, now())
  where id = p_item_id returning * into v_item;
  return private.item_view(v_item, v_me.role);
end $$;

-- Also undoes a purchase marked by mistake. Items inside an order only go back by cancelling it.
create or replace function public.release_item(p_item_id uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.members := private.require_member('{admin,gestor,miembro}');
  v_item public.items := private.require_item(p_item_id, v_me.family_id);
begin
  if v_item.status not in ('reservado', 'comprado') or exists (
    select 1 from public.order_items oi join public.orders o on o.id = oi.order_id
    where oi.item_id = p_item_id and o.status <> 'cancelado'
  ) then
    raise exception 'no_disponible';
  end if;
  if v_me.role = 'miembro' and v_item.claimed_by <> v_me.id then raise exception 'sin_permiso'; end if;

  update public.items set status = 'falta', claimed_by = null, claimed_at = null
  where id = p_item_id returning * into v_item;
  return private.item_view(v_item, v_me.role);
end $$;

revoke all on function public.buy_item(uuid) from public, anon;
grant execute on function public.buy_item(uuid) to authenticated;
