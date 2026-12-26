create function private.current_member()
returns public.members
language sql stable security definer set search_path = ''
as $$
  select m.* from public.members m
  where m.user_id = (select auth.uid())
    and m.removed_at is null
    and exists (
      select 1 from auth.sessions s
      where s.id = ((select auth.jwt()) ->> 'session_id')::uuid
    )
$$;

create function private.current_member_id() returns uuid
language sql stable security definer set search_path = ''
as $$ select (private.current_member()).id $$;

create function private.current_family_id() returns uuid
language sql stable security definer set search_path = ''
as $$ select (private.current_member()).family_id $$;

create function private.current_role_name() returns text
language sql stable security definer set search_path = ''
as $$ select (private.current_member()).role $$;

revoke all on all functions in schema private from public;
grant usage on schema private to authenticated;
grant execute on function
  private.current_member_id(), private.current_family_id(), private.current_role_name()
to authenticated;

alter table public.families enable row level security;
alter table public.members enable row level security;
alter table public.products enable row level security;
alter table public.items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table private.member_access enable row level security;
alter table private.activation_attempts enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant select on public.families, public.members, public.products, public.items,
  public.orders, public.order_items to authenticated;
grant insert (family_id, name, default_quantity, unit, category, store_url, active)
  on public.products to authenticated;
grant update (name, default_quantity, unit, category, store_url, active)
  on public.products to authenticated;
grant insert (family_id, product_id, name, quantity, unit, urgent, note, created_by, idempotency_key)
  on public.items to authenticated;
grant update (product_id, name, quantity, unit, urgent, note) on public.items to authenticated;
grant delete on public.items to authenticated;

create policy families_read on public.families for select to authenticated
  using (id = (select private.current_family_id()));

create policy members_read on public.members for select to authenticated
  using (
    family_id = (select private.current_family_id())
    and (
      (select private.current_role_name()) <> 'colaborador'
      or id = (select private.current_member_id())
    )
  );

create policy products_read on public.products for select to authenticated
  using (
    family_id = (select private.current_family_id())
    and (select private.current_role_name()) <> 'colaborador'
  );

create policy products_insert on public.products for insert to authenticated
  with check (
    family_id = (select private.current_family_id())
    and (select private.current_role_name()) in ('admin', 'gestor')
  );

create policy products_update on public.products for update to authenticated
  using (
    family_id = (select private.current_family_id())
    and (select private.current_role_name()) in ('admin', 'gestor')
  )
  with check (family_id = (select private.current_family_id()));

create policy items_read on public.items for select to authenticated
  using (
    family_id = (select private.current_family_id())
    and (select private.current_role_name()) <> 'colaborador'
  );

create policy items_insert on public.items for insert to authenticated
  with check (
    family_id = (select private.current_family_id())
    and (select private.current_role_name()) in ('admin', 'gestor')
    and created_by = (select private.current_member_id())
  );

create policy items_update on public.items for update to authenticated
  using (
    family_id = (select private.current_family_id())
    and (select private.current_role_name()) in ('admin', 'gestor')
  )
  with check (family_id = (select private.current_family_id()));

create policy items_delete on public.items for delete to authenticated
  using (
    family_id = (select private.current_family_id())
    and (select private.current_role_name()) in ('admin', 'gestor')
    and status = 'falta'
  );

create policy orders_read on public.orders for select to authenticated
  using (
    family_id = (select private.current_family_id())
    and (select private.current_role_name()) <> 'colaborador'
  );

create policy order_items_read on public.order_items for select to authenticated
  using (
    exists (select 1 from public.orders o where o.id = order_id)
  );
