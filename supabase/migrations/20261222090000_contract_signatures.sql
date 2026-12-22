-- Envio do contrato para assinatura pela Autentique: um por onboarding.
-- Só a função do servidor grava; quem pode ver contratos lê o andamento e os links.
create table public.contract_signatures (
  onboarding_id uuid primary key references public.onboardings(id) on delete cascade,
  agency_id uuid not null references public.agencies(id) on delete cascade,
  document_id text unique,
  sandbox boolean not null default false,
  signers jsonb not null default '[]'::jsonb check (jsonb_typeof(signers) = 'array'),
  signed_path text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index contract_signatures_agency_idx on public.contract_signatures (agency_id);

alter table public.contract_signatures enable row level security;
revoke all on public.contract_signatures from anon, authenticated;
grant select on public.contract_signatures to authenticated;

create policy contract_signatures_viewers on public.contract_signatures for select to authenticated
  using ((select public.can_view_contracts()) and agency_id = (select public.current_agency_id()));
