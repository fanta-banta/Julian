-- Keine Zeit: Zeit-Anfragen per E-Mail an die Eltern
-- Zugriff nur über die Edge Function "keinezeit" (Service-Rolle). RLS ohne Regeln = niemand sonst.

create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),
  secret_hash text not null,
  parent_email text not null,
  child_name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.time_requests (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices(id) on delete cascade,
  token_hash text not null,
  wanted_minutes int not null,
  message text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'denied')),
  granted_minutes int,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  decided_at timestamptz,
  delivered_at timestamptz
);

create index if not exists time_requests_device_idx on public.time_requests (device_id, created_at desc);
create index if not exists devices_email_idx on public.devices (parent_email, created_at desc);

alter table public.devices enable row level security;
alter table public.time_requests enable row level security;
