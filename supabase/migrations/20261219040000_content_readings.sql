-- Última leitura da IA de cada cliente (Resumo para o social media).
create table public.content_readings (
  client_id uuid primary key references public.clients(id) on delete cascade,
  agency_id uuid not null references public.agencies(id) on delete cascade,
  reading jsonb not null,
  period_from date not null,
  period_to date not null,
  analyzed integer not null default 0,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

alter table public.content_readings enable row level security;
revoke all on public.content_readings from anon;

create policy content_readings_select_agency on public.content_readings
  for select to authenticated
  using (agency_id = (select current_agency_id()));

create policy content_readings_insert_agency on public.content_readings
  for insert to authenticated
  with check (
    agency_id = (select current_agency_id())
    and exists (select 1 from public.clients c where c.id = client_id and c.agency_id = (select current_agency_id()))
  );

create policy content_readings_update_agency on public.content_readings
  for update to authenticated
  using (agency_id = (select current_agency_id()))
  with check (
    agency_id = (select current_agency_id())
    and exists (select 1 from public.clients c where c.id = client_id and c.agency_id = (select current_agency_id()))
  );
