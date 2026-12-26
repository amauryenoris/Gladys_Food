create schema if not exists private;

create table public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  timezone text not null default 'America/New_York',
  created_at timestamptz not null default now()
);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  display_name text not null check (char_length(display_name) between 1 and 60),
  role text not null check (role in ('admin', 'gestor', 'miembro', 'colaborador')),
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  unique (id, family_id),
  unique (user_id)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  default_quantity numeric(10, 2) not null default 1 check (default_quantity > 0),
  unit text not null check (char_length(unit) between 1 and 20),
  category text,
  store_url text,
  active boolean not null default true,
  unique (id, family_id)
);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  product_id uuid,
  name text not null check (char_length(name) between 1 and 80),
  quantity numeric(10, 2) not null check (quantity > 0),
  unit text not null check (char_length(unit) between 1 and 20),
  urgent boolean not null default false,
  note text check (char_length(note) <= 500),
  status text not null default 'falta' check (status in ('falta', 'reservado', 'comprado', 'entregado')),
  claimed_by uuid,
  claimed_at timestamptz,
  delivered_at timestamptz,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  idempotency_key uuid,
  unique (id, family_id),
  unique (created_by, idempotency_key),
  foreign key (product_id, family_id) references public.products (id, family_id),
  foreign key (claimed_by, family_id) references public.members (id, family_id),
  foreign key (created_by, family_id) references public.members (id, family_id)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  buyer_id uuid not null,
  store_name text not null,
  store_url text,
  order_number text,
  purchased_at timestamptz not null default now(),
  estimated_delivery date,
  status text not null default 'comprado' check (status in ('comprado', 'entregado', 'cancelado')),
  currency char(3) not null default 'USD',
  shipping_cost numeric(12, 2) not null default 0 check (shipping_cost >= 0),
  total numeric(12, 2) not null check (total >= 0),
  note text,
  unique (id, family_id),
  foreign key (buyer_id, family_id) references public.members (id, family_id)
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  item_id uuid not null references public.items (id) on delete cascade,
  name text not null,
  quantity numeric(10, 2) not null check (quantity > 0),
  unit text not null,
  price numeric(12, 2) check (price >= 0),
  unique (order_id, item_id)
);

create index on public.members (family_id);
create index on public.products (family_id);
create index on public.items (family_id, status);
create index on public.orders (family_id, purchased_at);
create index on public.order_items (item_id);

create table private.member_access (
  member_id uuid primary key references public.members (id) on delete cascade,
  activation_code_hash text unique,
  activation_expires_at timestamptz,
  activated_at timestamptz,
  pin_hash text,
  device_hash text unique,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  blocked_at timestamptz
);

create table private.activation_attempts (
  ip_hash text not null,
  attempted_at timestamptz not null default now()
);
create index on private.activation_attempts (ip_hash, attempted_at);
