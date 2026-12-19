-- Contrato gerado no onboarding. Os dados (e o texto do modelo) ficam só no banco, visíveis a administradores.
create table public.onboarding_contracts (
  onboarding_id uuid primary key references public.onboardings(id) on delete cascade,
  agency_id uuid not null default public.current_agency_id() references public.agencies(id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  updated_at timestamptz not null default now()
);
create index onboarding_contracts_agency_idx on public.onboarding_contracts (agency_id);

create table public.agency_contract_settings (
  agency_id uuid primary key default public.current_agency_id() references public.agencies(id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  updated_at timestamptz not null default now()
);

alter table public.onboarding_contracts enable row level security;
alter table public.agency_contract_settings enable row level security;
revoke all on public.onboarding_contracts, public.agency_contract_settings from anon;

create policy onboarding_contracts_admin on public.onboarding_contracts for all to authenticated
  using (public.has_role((select auth.uid()), 'admin'::public.app_role) and agency_id = (select current_agency_id()))
  with check (
    public.has_role((select auth.uid()), 'admin'::public.app_role)
    and agency_id = (select current_agency_id())
    and exists (select 1 from public.onboardings o where o.id = onboarding_id and o.agency_id = (select current_agency_id()))
  );

create policy agency_contract_settings_admin on public.agency_contract_settings for all to authenticated
  using (public.has_role((select auth.uid()), 'admin'::public.app_role) and agency_id = (select current_agency_id()))
  with check (public.has_role((select auth.uid()), 'admin'::public.app_role) and agency_id = (select current_agency_id()));
