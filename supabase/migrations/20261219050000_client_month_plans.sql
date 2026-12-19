-- Plano do mês de cada cliente: objetivo, entregas, metas e KPI, definidos antes do planejamento.
create table public.client_month_plans (
  client_id uuid not null references public.clients(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  agency_id uuid not null default public.current_agency_id() references public.agencies(id) on delete cascade,
  objective_type text check (objective_type in ('servico', 'contatos', 'seguidores', 'engajar')),
  objective text,
  deliveries jsonb not null default '[]'::jsonb,
  targets jsonb not null default '{}'::jsonb,
  baseline jsonb not null default '{}'::jsonb,
  kpi_main text,
  kpi_support text,
  kpi_client text,
  released_at timestamptz,
  released_by uuid,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (client_id, month)
);

alter table public.client_month_plans enable row level security;
revoke all on public.client_month_plans from anon;

create policy client_month_plans_select_agency on public.client_month_plans
  for select to authenticated
  using (agency_id = (select current_agency_id()));

create policy client_month_plans_insert_agency on public.client_month_plans
  for insert to authenticated
  with check (
    agency_id = (select current_agency_id())
    and exists (select 1 from public.clients c where c.id = client_id and c.agency_id = (select current_agency_id()))
  );

create policy client_month_plans_update_agency on public.client_month_plans
  for update to authenticated
  using (agency_id = (select current_agency_id()))
  with check (
    agency_id = (select current_agency_id())
    and exists (select 1 from public.clients c where c.id = client_id and c.agency_id = (select current_agency_id()))
  );

-- Liberar um mês sem plano é só do admin.
create function public.client_month_plans_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  changing_release boolean;
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    changing_release := new.released_at is not null;
    new.released_by := null;
  else
    changing_release := new.released_at is distinct from old.released_at;
    new.released_by := old.released_by;
  end if;
  if changing_release then
    if not public.has_role(auth.uid(), 'admin'::public.app_role) then
      raise exception 'Só um admin pode liberar o mês sem plano';
    end if;
    new.released_by := case when new.released_at is null then null else auth.uid() end;
  end if;
  return new;
end;
$$;

create trigger client_month_plans_guard
  before insert or update on public.client_month_plans
  for each row execute function public.client_month_plans_guard();
