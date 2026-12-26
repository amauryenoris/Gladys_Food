-- Without a key, NULL "is distinct from" NULL was false and hid every earlier item.
create or replace function public.add_item(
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
      and (p_idempotency_key is null or idempotency_key is distinct from p_idempotency_key)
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
