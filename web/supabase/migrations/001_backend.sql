-- Wallet authorization is enforced by the app server. There is no direct browser Data API access.
create table public.lease_documents (
  deployment text not null,
  lease_id text not null,
  terms_hash text not null,
  canonical_json text not null,
  created_by text not null,
  created_at timestamptz not null,
  invite_envelope jsonb,
  primary key (deployment, lease_id)
);

create table public.events_cache (
  deployment text not null,
  tx_hash text not null,
  log_index integer not null,
  block bigint not null,
  lease_id text not null,
  name text not null,
  args_json jsonb not null,
  primary key (deployment, tx_hash, log_index)
);
create index events_cache_lease on public.events_cache (deployment, lease_id, block desc, log_index desc);

create table public.sync_state (
  deployment text primary key,
  last_block bigint not null
);

create table public.pending_settlements (
  deployment text not null,
  lease_id text not null,
  primary key (deployment, lease_id)
);

alter table public.lease_documents enable row level security;
alter table public.events_cache enable row level security;
alter table public.sync_state enable row level security;
alter table public.pending_settlements enable row level security;

revoke all on public.lease_documents, public.events_cache, public.sync_state, public.pending_settlements from public, anon, authenticated;
grant select, insert, update, delete on public.lease_documents, public.events_cache, public.sync_state, public.pending_settlements to service_role;
