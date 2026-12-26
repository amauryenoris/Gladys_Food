-- claimed_at becomes the day of the purchase, so the history is filed under the right month.
create or replace function public.buy_item(p_item_id uuid) returns jsonb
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

  update public.items set status = 'comprado', claimed_by = v_me.id, claimed_at = now()
  where id = p_item_id returning * into v_item;
  return private.item_view(v_item, v_me.role);
end $$;

create function public.purchase_history(p_month date) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me public.members := private.require_member('{admin,gestor,miembro}');
begin
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', i.id, 'name', i.name, 'quantity', i.quantity, 'unit', i.unit,
      'status', i.status, 'bought_at', i.claimed_at, 'bought_by', m.display_name
    ) order by i.claimed_at desc, i.id), '[]')
    from public.items i
    join public.families f on f.id = i.family_id
    join public.members m on m.id = i.claimed_by
    where i.family_id = v_me.family_id
      and i.status in ('comprado', 'entregado')
      and i.claimed_at >= p_month::timestamp at time zone f.timezone
      and i.claimed_at < (p_month + interval '1 month') at time zone f.timezone
  );
end $$;

revoke all on function public.purchase_history(date) from public, anon;
grant execute on function public.purchase_history(date) to authenticated;
