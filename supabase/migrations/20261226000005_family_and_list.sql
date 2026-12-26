-- Errors are raised with the API error code as the message.
create function private.require_member(p_roles text[]) returns public.members
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me public.members := private.current_member();
begin
  if v_me.id is null then raise exception 'no_autenticado'; end if;
  if not v_me.role = any (p_roles) then raise exception 'sin_permiso'; end if;
  return v_me;
end $$;

create function private.item_view(p_item public.items, p_role text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select case when p_role = 'colaborador' then
    jsonb_build_object(
      'id', p_item.id, 'name', p_item.name, 'quantity', p_item.quantity,
      'unit', p_item.unit, 'urgent', p_item.urgent, 'status', p_item.status)
  else
    to_jsonb(p_item) - 'family_id' - 'idempotency_key' || jsonb_build_object(
      'created_by_name', (select display_name from public.members where id = p_item.created_by),
      'claimed_by_name', (select display_name from public.members where id = p_item.claimed_by))
  end
$$;

create function private.require_item(p_item_id uuid, p_family_id uuid) returns public.items
language plpgsql security definer set search_path = ''
as $$
declare
  v_item public.items;
begin
  select * into v_item from public.items where id = p_item_id and family_id = p_family_id for update;
  if not found then raise exception 'no_encontrado'; end if;
  return v_item;
end $$;

create function public.get_item(p_item_id uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.members := private.require_member('{admin,gestor,miembro}');
begin
  return private.item_view(private.require_item(p_item_id, v_me.family_id), v_me.role);
end $$;

create function public.list_items(
  p_status text, p_after_urgent boolean, p_after_created_at timestamptz, p_after_id uuid, p_limit integer
) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me public.members := private.require_member('{admin,gestor,miembro,colaborador}');
begin
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'item', private.item_view(page::public.items, v_me.role),
      'key', jsonb_build_array(page.urgent, page.created_at, page.id)
    ) order by page.urgent desc, page.created_at, page.id), '[]')
    from (
      select i.* from public.items i
      where i.family_id = v_me.family_id
        and (p_status is null and i.status <> 'entregado' or i.status = p_status)
        and (v_me.role <> 'colaborador' or i.status <> 'entregado')
        and (p_after_id is null
          or (not i.urgent, i.created_at, i.id) > (not p_after_urgent, p_after_created_at, p_after_id))
      order by i.urgent desc, i.created_at, i.id
      limit p_limit
    ) page
  );
end $$;

create function public.add_item(
  p_name text, p_quantity numeric, p_unit text, p_urgent boolean,
  p_note text, p_product_id uuid, p_idempotency_key uuid
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.members := private.require_member('{admin,gestor,colaborador}');
  v_item public.items;
  v_is_listed boolean;
begin
  select exists (
    select 1 from public.items where family_id = v_me.family_id and status <> 'entregado'
      and lower(btrim(name)) = lower(btrim(p_name))
      and idempotency_key is distinct from p_idempotency_key
  ) into v_is_listed;

  insert into public.items (family_id, product_id, name, quantity, unit, urgent, note, created_by, idempotency_key)
  values (v_me.family_id, p_product_id, btrim(p_name), p_quantity, p_unit, p_urgent, p_note, v_me.id, p_idempotency_key)
  on conflict (created_by, idempotency_key) do nothing
  returning * into v_item;

  if v_item.id is not null then
    return jsonb_build_object('item', private.item_view(v_item, v_me.role), 'already_listed', v_is_listed, 'is_new', true);
  end if;

  select * into v_item from public.items where created_by = v_me.id and idempotency_key = p_idempotency_key;
  return jsonb_build_object('item', private.item_view(v_item, v_me.role), 'already_listed', v_is_listed, 'is_new', false);
end $$;

-- The row lock in require_item makes simultaneous claims wait and then see the winner.
create function public.claim_item(p_item_id uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.members := private.require_member('{admin,gestor,miembro}');
  v_item public.items := private.require_item(p_item_id, v_me.family_id);
begin
  if v_item.status = 'reservado' then
    raise exception 'ya_reservado' using detail =
      (select display_name from public.members where id = v_item.claimed_by);
  end if;
  if v_item.status <> 'falta' then raise exception 'no_disponible'; end if;

  update public.items set status = 'reservado', claimed_by = v_me.id, claimed_at = now()
  where id = p_item_id returning * into v_item;
  return private.item_view(v_item, v_me.role);
end $$;

create function public.release_item(p_item_id uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.members := private.require_member('{admin,gestor,miembro}');
  v_item public.items := private.require_item(p_item_id, v_me.family_id);
begin
  if v_item.status <> 'reservado' then raise exception 'no_disponible'; end if;
  if v_me.role = 'miembro' and v_item.claimed_by <> v_me.id then raise exception 'sin_permiso'; end if;

  update public.items set status = 'falta', claimed_by = null, claimed_at = null
  where id = p_item_id returning * into v_item;
  return private.item_view(v_item, v_me.role);
end $$;

create function public.deliver_item(p_item_id uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.members := private.require_member('{admin,gestor}');
  v_item public.items := private.require_item(p_item_id, v_me.family_id);
begin
  if v_item.status <> 'comprado' then raise exception 'no_disponible'; end if;

  update public.items set status = 'entregado', delivered_at = now()
  where id = p_item_id returning * into v_item;

  update public.orders o set status = 'entregado'
  where o.status = 'comprado'
    and o.id in (select order_id from public.order_items where item_id = p_item_id)
    and not exists (
      select 1 from public.order_items oi join public.items i on i.id = oi.item_id
      where oi.order_id = o.id and i.status <> 'entregado'
    );
  return private.item_view(v_item, v_me.role);
end $$;

create function public.reorder_item(p_item_id uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.members := private.require_member('{admin,gestor}');
  v_item public.items := private.require_item(p_item_id, v_me.family_id);
begin
  if v_item.status = 'falta' then raise exception 'no_disponible'; end if;

  insert into public.items (family_id, product_id, name, quantity, unit, urgent, note, created_by)
  values (v_me.family_id, v_item.product_id, v_item.name, v_item.quantity, v_item.unit, v_item.urgent, v_item.note, v_me.id)
  returning * into v_item;
  return private.item_view(v_item, v_me.role);
end $$;

create function public.list_products(p_after_name text, p_after_id uuid, p_limit integer) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me public.members := private.require_member('{admin,gestor,miembro,colaborador}');
begin
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'item', case when v_me.role = 'colaborador'
        then jsonb_build_object('id', page.id, 'name', page.name, 'default_quantity', page.default_quantity,
          'unit', page.unit, 'category', page.category)
        else to_jsonb(page) - 'family_id' end,
      'key', jsonb_build_array(page.name, page.id)
    ) order by page.name, page.id), '[]')
    from (
      select p.* from public.products p
      where p.family_id = v_me.family_id
        and (v_me.role <> 'colaborador' or p.active)
        and (p_after_id is null or (p.name, p.id) > (p_after_name, p_after_id))
      order by p.name, p.id
      limit p_limit
    ) page
  );
end $$;

create function public.list_members(p_after_created_at timestamptz, p_after_id uuid, p_limit integer) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me public.members := private.require_member('{admin,gestor,miembro}');
begin
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'item', jsonb_build_object('id', page.id, 'display_name', page.display_name, 'role', page.role),
      'key', jsonb_build_array(page.created_at, page.id)
    ) order by page.created_at, page.id), '[]')
    from (
      select m.* from public.members m
      where m.family_id = v_me.family_id and m.removed_at is null
        and (p_after_id is null or (m.created_at, m.id) > (p_after_created_at, p_after_id))
      order by m.created_at, m.id
      limit p_limit
    ) page
  );
end $$;

-- Locks the family so two admins cannot demote each other at the same time.
create function private.require_target(p_member_id uuid, p_family_id uuid, p_keeps_admin boolean)
returns public.members
language plpgsql security definer set search_path = ''
as $$
declare
  v_target public.members;
begin
  perform 1 from public.families where id = p_family_id for update;

  select * into v_target from public.members
  where id = p_member_id and family_id = p_family_id and removed_at is null;
  if not found then raise exception 'no_encontrado'; end if;

  if v_target.role = 'admin' and not p_keeps_admin and (
    select count(*) from public.members
    where family_id = p_family_id and role = 'admin' and removed_at is null
  ) = 1 then
    raise exception 'ultimo_admin';
  end if;
  return v_target;
end $$;

create function public.update_member(p_member_id uuid, p_name text, p_role text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.members := private.require_member('{admin}');
  v_target public.members := private.require_target(p_member_id, v_me.family_id, p_role is null or p_role = 'admin');
begin
  update public.members set
    display_name = coalesce(p_name, v_target.display_name), role = coalesce(p_role, v_target.role)
  where id = p_member_id returning * into v_target;
  return jsonb_build_object('id', v_target.id, 'display_name', v_target.display_name, 'role', v_target.role);
end $$;

create function public.remove_member(p_member_id uuid) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.members := private.require_member('{admin}');
  v_target public.members := private.require_target(p_member_id, v_me.family_id, false);
begin
  update public.members set removed_at = now() where id = p_member_id;
  delete from private.member_access where member_id = p_member_id;
  update public.items set status = 'falta', claimed_by = null, claimed_at = null
  where claimed_by = p_member_id and status = 'reservado';
  return v_target.user_id;
end $$;

revoke all on function
  private.require_member(text[]), private.item_view(public.items, text),
  private.require_item(uuid, uuid), private.require_target(uuid, uuid, boolean)
from public;

do $$
declare
  signature regprocedure;
begin
  for signature in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'get_item', 'list_items', 'add_item', 'claim_item', 'release_item', 'deliver_item',
      'reorder_item', 'list_products', 'list_members', 'update_member', 'remove_member'
    )
  loop
    execute format('revoke all on function %s from public, anon', signature);
    execute format('grant execute on function %s to authenticated', signature);
  end loop;
end $$;
