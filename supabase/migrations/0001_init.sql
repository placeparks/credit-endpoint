-- 0001_init.sql
-- Future-proof credits schema for external platforms

create extension if not exists "uuid-ossp";

create table if not exists public.accounts (
  id uuid primary key default uuid_generate_v4(),
  type text not null check (type in ('user', 'guild', 'org', 'project')),
  name text,
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now()
);

create table if not exists public.account_identities (
  id uuid primary key default uuid_generate_v4(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  platform text not null,
  external_id text not null,
  external_context jsonb not null default '{}',
  created_at timestamptz not null default now(),
  unique (platform, external_id)
);

create table if not exists public.credit_balances (
  account_id uuid primary key references public.accounts(id) on delete cascade,
  balance integer not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.credits_ledger (
  id uuid primary key default uuid_generate_v4(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  amount integer not null,
  reason text not null,
  reference_id text,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create unique index if not exists credits_ledger_reference_id_unique
  on public.credits_ledger(reference_id)
  where reference_id is not null;

create table if not exists public.orders (
  id uuid primary key default uuid_generate_v4(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'paid', 'canceled', 'refunded')),
  subtotal_cents integer not null,
  currency text not null default 'usd',
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default uuid_generate_v4(),
  order_id uuid not null references public.orders(id) on delete cascade,
  provider text not null,
  provider_payment_id text,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'failed', 'refunded')),
  amount_cents integer not null,
  currency text not null default 'usd',
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists payments_provider_payment_id_idx
  on public.payments(provider_payment_id);

create index if not exists credits_ledger_account_id_idx
  on public.credits_ledger(account_id);

create index if not exists account_identities_account_id_idx
  on public.account_identities(account_id);

create index if not exists orders_account_id_idx
  on public.orders(account_id);

create or replace function public.increment_credit_balance(
  p_account_id uuid,
  p_amount integer
) returns void as $$
begin
  update public.credit_balances
    set balance = balance + p_amount,
        updated_at = now()
  where account_id = p_account_id;
end;
$$ language plpgsql security definer;
