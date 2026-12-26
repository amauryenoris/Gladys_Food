create function public.bootstrap_family(
  p_family_name text, p_admin_name text, p_user_id uuid,
  p_code_hash text, p_expires_at timestamptz
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_family_id uuid;
  v_member_id uuid;
begin
  insert into public.families (name) values (p_family_name) returning id into v_family_id;

  insert into public.members (family_id, user_id, display_name, role)
  values (v_family_id, p_user_id, p_admin_name, 'admin') returning id into v_member_id;

  insert into private.member_access (member_id, activation_code_hash, activation_expires_at)
  values (v_member_id, p_code_hash, p_expires_at);

  insert into public.products (family_id, name, unit)
  select v_family_id, seed.name, seed.unit
  from (values
    ('Arroz', 'libra'), ('Frijoles', 'libra'), ('Aceite', 'botella'),
    ('Leche en polvo', 'bolsa'), ('Café', 'paquete'), ('Azúcar', 'libra'),
    ('Sal', 'paquete'), ('Pasta', 'paquete'), ('Pollo', 'libra'),
    ('Huevos', 'docena'), ('Puré de tomate', 'lata'), ('Galletas', 'paquete')
  ) as seed (name, unit);

  return v_member_id;
end $$;

create function public.create_member(
  p_actor_user_id uuid, p_user_id uuid, p_name text, p_role text,
  p_code_hash text, p_expires_at timestamptz
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_family_id uuid;
  v_member_id uuid;
begin
  select family_id into v_family_id from public.members
  where user_id = p_actor_user_id and role = 'admin' and removed_at is null;
  if v_family_id is null then return null; end if;

  insert into public.members (family_id, user_id, display_name, role)
  values (v_family_id, p_user_id, p_name, p_role) returning id into v_member_id;

  insert into private.member_access (member_id, activation_code_hash, activation_expires_at)
  values (v_member_id, p_code_hash, p_expires_at);

  return v_member_id;
end $$;

-- A null actor is only used by the local recovery script.
create function public.reset_member_access(
  p_actor_user_id uuid, p_member_id uuid, p_new_user_id uuid,
  p_code_hash text, p_expires_at timestamptz
) returns table (is_reset boolean, old_user_id uuid)
language plpgsql security definer set search_path = ''
as $$
declare
  v_old_user_id uuid;
begin
  select m.user_id into v_old_user_id from public.members m
  where m.id = p_member_id and m.removed_at is null
    and (p_actor_user_id is null or m.family_id in (
      select a.family_id from public.members a
      where a.user_id = p_actor_user_id and a.role = 'admin' and a.removed_at is null
    ))
  for update;
  if not found then return query select false, null::uuid; return; end if;

  update public.members set user_id = p_new_user_id where id = p_member_id;

  update private.member_access set
    activation_code_hash = p_code_hash, activation_expires_at = p_expires_at,
    activated_at = null, pin_hash = null, device_hash = null,
    failed_attempts = 0, locked_until = null, blocked_at = null
  where member_id = p_member_id;

  return query select true, v_old_user_id;
end $$;

create function public.register_activation_attempt(p_ip_hash text, p_limit integer)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext(p_ip_hash));
  delete from private.activation_attempts where attempted_at < now() - interval '1 hour';

  if (select count(*) from private.activation_attempts where ip_hash = p_ip_hash) >= p_limit then
    return false;
  end if;

  insert into private.activation_attempts (ip_hash) values (p_ip_hash);
  return true;
end $$;

-- A single UPDATE consumes the code, so two simultaneous requests cannot both use it.
create function public.complete_activation(p_code_hash text, p_pin_hash text, p_device_hash text)
returns table (member_id uuid, user_id uuid)
language sql security definer set search_path = ''
as $$
  update private.member_access a set
    activation_code_hash = null, activation_expires_at = null, activated_at = now(),
    pin_hash = p_pin_hash, device_hash = p_device_hash
  from public.members m
  where m.id = a.member_id and m.removed_at is null
    and a.activation_code_hash = p_code_hash and a.activation_expires_at > now()
  returning m.id, m.user_id
$$;

-- Counts the attempt before the PIN is checked, under a row lock.
create function public.start_pin_attempt(p_device_hash text)
returns table (outcome text, member_id uuid, user_id uuid, pin_hash text)
language plpgsql security definer set search_path = ''
as $$
declare
  v_access private.member_access;
  v_user_id uuid;
  v_attempts integer;
begin
  select a.* into v_access from private.member_access a
  where a.device_hash = p_device_hash for update;

  select m.user_id into v_user_id from public.members m
  where m.id = v_access.member_id and m.removed_at is null;

  if v_user_id is null then
    return query select 'unknown', null::uuid, null::uuid, null::text; return;
  end if;
  if v_access.blocked_at is not null then
    return query select 'blocked', null::uuid, null::uuid, null::text; return;
  end if;
  if v_access.locked_until > now() then
    return query select 'locked', null::uuid, null::uuid, null::text; return;
  end if;

  v_attempts := v_access.failed_attempts + 1;
  update private.member_access a set
    failed_attempts = v_attempts,
    blocked_at = case when v_attempts >= 10 then now() end,
    locked_until = case when v_attempts % 5 = 0 then now() + interval '15 minutes' end
  where a.member_id = v_access.member_id;

  return query select 'allowed', v_access.member_id, v_user_id, v_access.pin_hash;
end $$;

create function public.clear_pin_attempts(p_member_id uuid) returns void
language sql security definer set search_path = ''
as $$
  update private.member_access
  set failed_attempts = 0, locked_until = null, blocked_at = null
  where member_id = p_member_id
$$;

create function public.find_device_access(p_device_hash text)
returns table (user_id uuid)
language sql stable security definer set search_path = ''
as $$
  select m.user_id from private.member_access a
  join public.members m on m.id = a.member_id
  where a.device_hash = p_device_hash and a.blocked_at is null and m.removed_at is null
$$;

do $$
declare
  signature regprocedure;
begin
  for signature in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'bootstrap_family', 'create_member', 'reset_member_access', 'register_activation_attempt',
      'complete_activation', 'start_pin_attempt', 'clear_pin_attempts', 'find_device_access'
    )
  loop
    execute format('revoke all on function %s from public, anon, authenticated', signature);
    execute format('grant execute on function %s to service_role', signature);
  end loop;
end $$;
